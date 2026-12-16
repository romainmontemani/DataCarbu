import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Gestion d'accès (ADR-012) : site public ; écrans de l'équipe sous session ; clé interne pour le service agents.
const session = { valeur: null as null | { user: { id: string } } };
vi.mock("@/lib/auth", () => ({ auth: () => ({ api: { getSession: async () => session.valeur } }) }));
const { proxy } = await import("../proxy");

const requete = (chemin: string, entetes: Record<string, string> = {}) =>
  new NextRequest(new URL(chemin, "http://localhost:3000"), { headers: entetes });

describe("proxy (accès)", () => {
  beforeEach(() => { session.valeur = null; process.env.PLATEFORME_CLE = "cle-interne-de-test-32-caracteres"; });

  it("site public : pages et API de lecture ouvertes sans session", async () => {
    for (const chemin of ["/", "/autour", "/simulateur", "/assistant", "/api/v1/prix", "/api/v1/stations/proches", "/api/v1/assistant"])
      expect((await proxy(requete(chemin))).status, chemin).toBe(200);
  });
  it("écran de l'équipe sans session : redirection vers la connexion, avec la page demandée", async () => {
    const r = await proxy(requete("/agents"));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("http://localhost:3000/connexion?suite=%2Fagents");
    expect((await proxy(requete("/actions"))).status).toBe(307);
  });
  it("API de l'équipe sans session : 401 au format d'erreur commun", async () => {
    for (const chemin of ["/api/v1/agents", "/api/v1/agents/workflows/rapport_hebdomadaire", "/api/v1/actions", "/api/v1/actions/3"]) {
      const r = await proxy(requete(chemin));
      expect(r.status, chemin).toBe(401);
      expect(await r.json()).toEqual({ erreur: "connexion requise" });
    }
  });
  it("un chemin qui commence comme un écran protégé n'est pas confondu", async () => {
    expect((await proxy(requete("/agentsx"))).status).toBe(200);
  });
  it("clé interne : acceptée sur l'API de l'équipe seulement, pas sur les pages", async () => {
    const cle = { authorization: "Bearer cle-interne-de-test-32-caracteres" };
    expect((await proxy(requete("/api/v1/actions", cle))).status).toBe(200);
    expect((await proxy(requete("/agents", cle))).status).toBe(307);
  });
  it("mauvaise clé, clé non ASCII ou clé non configurée : refusées sans erreur", async () => {
    expect((await proxy(requete("/api/v1/actions", { authorization: "Bearer mauvaise" }))).status).toBe(401);
    expect((await proxy(requete("/api/v1/actions", { authorization: "Bearer cle-interne-de-test-32-caractèrs" }))).status).toBe(401);
    delete process.env.PLATEFORME_CLE;
    expect((await proxy(requete("/api/v1/actions", { authorization: "Bearer " }))).status).toBe(401);
  });
  it("membre de l'équipe connecté : écrans et API de l'équipe ouverts", async () => {
    session.valeur = { user: { id: "u1" } };
    expect((await proxy(requete("/actions"))).status).toBe(200);
    expect((await proxy(requete("/api/v1/agents"))).status).toBe(200);
  });
});

describe("proxy (limites par adresse IP, recette S3 et S6)", () => {
  beforeEach(() => { session.valeur = null; process.env.PLATEFORME_CLE = "cle-interne-de-test-32-caracteres"; });
  const question = (ip: string, entetes: Record<string, string> = {}) =>
    new NextRequest(new URL("/api/v1/assistant", "http://localhost:3000"), { method: "POST", headers: { "x-forwarded-for": ip, ...entetes } });

  it("assistant : 20 questions par heure et par adresse, puis 429 avec Retry-After ; les autres adresses passent", async () => {
    for (let i = 0; i < 20; i++) expect((await proxy(question("192.168.100.1"))).status).toBe(200);
    const r = await proxy(question("192.168.100.1"));
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await r.json()).erreur).toMatch(/réessayez/);
    expect((await proxy(question("192.168.100.2"))).status).toBe(200);
  });
  it("une fausse adresse écrite par le client en tête de X-Forwarded-For ne contourne pas la limite", async () => {
    for (let i = 0; i < 20; i++) await proxy(question(`10.0.0.${i}, 192.168.100.3`));
    expect((await proxy(question("10.9.9.9, 192.168.100.3"))).status).toBe(429);
  });
  it("API publique : 120 requêtes par minute et par adresse ; le service agents (clé interne) n'est pas limité", async () => {
    const api = (ip: string, entetes: Record<string, string> = {}) =>
      new NextRequest(new URL("/api/v1/prix", "http://localhost:3000"), { headers: { "x-forwarded-for": ip, ...entetes } });
    for (let i = 0; i < 120; i++) await proxy(api("192.168.100.4"));
    expect((await proxy(api("192.168.100.4"))).status).toBe(429);
    const cle = { authorization: "Bearer cle-interne-de-test-32-caracteres" };
    for (let i = 0; i < 130; i++) expect((await proxy(api("192.168.100.5", cle))).status).toBe(200);
  });
});
