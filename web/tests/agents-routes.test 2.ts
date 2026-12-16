import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Passerelle site → service agents : session obligatoire, seuls les workflows prévus peuvent être lancés.
const etat = { utilisateur: null as string | null, appels: [] as string[] };
vi.mock("@/lib/agents", () => ({
  WORKFLOWS_LANCABLES: ["surveillance_collecte", "rapport_hebdomadaire"],
  utilisateur: async () => etat.utilisateur,
  appelerAgents: async (chemin: string) => { etat.appels.push(chemin); return Response.json({ statut: "success" }); },
}));
const { POST } = await import("../app/api/v1/agents/workflows/[id]/route");
const lancer = (id: string) => POST(new NextRequest(`http://localhost/api/v1/agents/workflows/${id}`, { method: "POST" }), { params: Promise.resolve({ id }) });

describe("lancement d'un workflow depuis le site", () => {
  beforeEach(() => { etat.utilisateur = "u1"; etat.appels = []; });
  it("sans session : 401, rien n'est appelé", async () => {
    etat.utilisateur = null;
    expect((await lancer("rapport_hebdomadaire")).status).toBe(401);
    expect(etat.appels).toEqual([]);
  });
  it("workflow inconnu : 404, rien n'est appelé", async () => {
    expect((await lancer("../../plateforme/actions")).status).toBe(404);
    expect(etat.appels).toEqual([]);
  });
  it("workflow prévu : transmis au service agents", async () => {
    expect((await lancer("surveillance_collecte")).status).toBe(200);
    expect(etat.appels).toEqual(["/plateforme/workflows/surveillance_collecte/lancer"]);
  });
});
