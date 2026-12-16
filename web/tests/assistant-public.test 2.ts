import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { visiteur } from "../lib/visiteur";

// Assistant public (ADR-012) : un visiteur sans compte a son propre identifiant, gardé dans un cookie.
const etat = { compte: null as string | null, envoye: [] as unknown[] };
vi.mock("@/lib/agents", () => ({
  utilisateur: async () => etat.compte,
  appelerAgents: async (_chemin: string, init: { corps?: unknown }) => { etat.envoye.push(init.corps); return NextResponse.json({ reponse: "ok" }); },
}));
const { POST } = await import("../app/api/v1/assistant/route");
const poser = (cookie?: string) => POST(new NextRequest("http://localhost/api/v1/assistant", {
  method: "POST", body: JSON.stringify({ message: "Où faire le plein à Lyon ?" }),
  headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
}));
const envoyePar = () => (etat.envoye.at(-1) as { utilisateur: string }).utilisateur;

describe("visiteur anonyme", () => {
  it("garde un identifiant valide, en crée un sinon (jamais une valeur injectée)", () => {
    const id = `v-${"a".repeat(32)}`;
    expect(visiteur(id)).toEqual({ id, nouveau: false });
    for (const mauvais of [undefined, "", "admin", "v-../../x", `v-${"g".repeat(32)}`]) {
      const v = visiteur(mauvais);
      expect(v.nouveau).toBe(true);
      expect(v.id).toMatch(/^v-[0-9a-f]{32}$/);
    }
  });
});

describe("POST /api/v1/assistant", () => {
  beforeEach(() => { etat.compte = null; etat.envoye = []; });
  it("sans compte : répond, avec un identifiant anonyme posé en cookie", async () => {
    const r = await poser();
    expect(r.status).toBe(200);
    const cookie = r.cookies.get("pc_visiteur");
    expect(cookie?.value).toMatch(/^v-[0-9a-f]{32}$/);
    expect(cookie?.httpOnly).toBe(true);
    expect(envoyePar()).toBe(cookie?.value);
  });
  it("visiteur qui revient : même identifiant, pas de nouveau cookie", async () => {
    const id = `v-${"b".repeat(32)}`;
    const r = await poser(`pc_visiteur=${id}`);
    expect(envoyePar()).toBe(id);
    expect(r.cookies.get("pc_visiteur")).toBeUndefined();
  });
  it("membre de l'équipe connecté : son compte, pas d'identifiant anonyme", async () => {
    etat.compte = "u1";
    const r = await poser();
    expect(envoyePar()).toBe("u1");
    expect(r.cookies.get("pc_visiteur")).toBeUndefined();
  });
});
