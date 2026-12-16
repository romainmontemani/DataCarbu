import { describe, expect, it } from "vitest";

// Valeurs fictives : aucun appel au modèle ni à la base dans ces tests (configuration seulement)
process.env.GROQ_API_KEY ??= "gsk_test";
process.env.DATABASE_URL_MASTRA ??= "postgresql://127.0.0.1:1/test";
const { AGENTS } = await import("../src/mastra/agents");
const { ETAPES_MAX } = await import("../src/mastra/config");

describe("agents", () => {
  it("chaque agent est enregistré sous son identifiant (sinon getAgent échoue)", () => {
    for (const [cle, agent] of Object.entries(AGENTS)) expect(agent.id).toBe(cle);
  });
  it("le superviseur n'a aucun outil en propre : il délègue aux 3 spécialistes", async () => {
    expect(Object.keys(await AGENTS.superviseur.listTools())).toEqual([]);
    expect(Object.keys(await AGENTS.superviseur.listAgents()).sort()).toEqual(["analyste", "prospecteur", "vigie"]);
  });
  it("seule la vigie peut préparer une alerte (écriture soumise à validation)", async () => {
    for (const [cle, a] of Object.entries(AGENTS)) {
      const outils = Object.values(await a.listTools()).map((t) => (t as { id: string }).id);
      if (cle !== "vigie" && cle !== "agent_unique") expect(outils).not.toContain("preparer_alerte");
    }
    expect(Object.values(await AGENTS.vigie.listTools()).map((t) => (t as { id: string }).id)).toContain("preparer_alerte");
  });
  it("plafonds d'étapes", () => expect(ETAPES_MAX).toEqual({ superviseur: 8, specialiste: 5, unique: 8 }));
});
