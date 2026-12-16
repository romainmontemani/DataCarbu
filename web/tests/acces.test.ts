import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Gestion d'accès : clients connectés seulement ; clé interne réservée à l'API (service agents).
const session = { valeur: null as null | { user: { id: string } } };
vi.mock("@/lib/auth", () => ({ auth: () => ({ api: { getSession: async () => session.valeur } }) }));
const { proxy } = await import("../proxy");

const requete = (chemin: string, entetes: Record<string, string> = {}) =>
  new NextRequest(new URL(chemin, "http://localhost:3000"), { headers: entetes });

describe("proxy (accès)", () => {
  beforeEach(() => { session.valeur = null; process.env.PLATEFORME_CLE = "cle-interne-de-test-32-caracteres"; });

  it("page sans session : redirection vers la connexion, avec la page demandée", async () => {
    const r = await proxy(requete("/autour"));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("http://localhost:3000/connexion?suite=%2Fautour");
  });
  it("API sans session : 401 au format d'erreur commun", async () => {
    const r = await proxy(requete("/api/v1/stations/proches"));
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ erreur: "connexion requise" });
  });
  it("clé interne : acceptée sur l'API seulement", async () => {
    const cle = { authorization: "Bearer cle-interne-de-test-32-caracteres" };
    expect((await proxy(requete("/api/v1/previsions", cle))).status).toBe(200);
    expect((await proxy(requete("/autour", cle))).status).toBe(307);
  });
  it("mauvaise clé, clé non ASCII ou clé non configurée : refusées sans erreur", async () => {
    expect((await proxy(requete("/api/v1/prix", { authorization: "Bearer mauvaise" }))).status).toBe(401);
    expect((await proxy(requete("/api/v1/prix", { authorization: "Bearer cle-interne-de-test-32-caractèrs" }))).status).toBe(401);
    delete process.env.PLATEFORME_CLE;
    expect((await proxy(requete("/api/v1/prix", { authorization: "Bearer " }))).status).toBe(401);
  });
  it("client connecté : pages et API ouvertes", async () => {
    session.valeur = { user: { id: "u1" } };
    expect((await proxy(requete("/actions"))).status).toBe(200);
    expect((await proxy(requete("/api/v1/actions"))).status).toBe(200);
  });
});
