import { describe, expect, it } from "vitest";
import { AVERTISSEMENT_CHIFFRE, borner, messageAssistant } from "../lib/discussion";

describe("discussion avec l'assistant", () => {
  it("réponse normale : texte, durée, pas d'avertissement si les chiffres sont vérifiés", () => {
    const m = messageAssistant(true, 200, { texte: " 1,839 € à Oullins ", verification: { ok: true }, mesures: { duree_ms: 12400 }, statut: "termine" });
    expect(m).toEqual({ auteur: "assistant", texte: "1,839 € à Oullins", note: "Réponse en 12,4 s", action: false });
  });
  it("chiffre introuvable dans les données : avertissement affiché", () => {
    expect(messageAssistant(true, 200, { texte: "x", verification: { ok: false } }).note).toBe(AVERTISSEMENT_CHIFFRE);
  });
  it("action proposée : lien vers la validation", () => {
    expect(messageAssistant(true, 200, { texte: "Alerte prête", statut: "en_attente_validation" }).action).toBe(true);
  });
  it("erreurs : quota, service indisponible, réseau", () => {
    expect(messageAssistant(false, 429, { erreur: "le modèle d'IA a atteint son quota (offre gratuite de Groq) : réessayez dans 14 min 24 s" }))
      .toMatchObject({ texte: "Le modèle d'IA a atteint son quota (offre gratuite de Groq) : réessayez dans 14 min 24 s.", note: "Les autres écrans restent utilisables." });
    expect(messageAssistant(false, 503, { erreur: "assistant indisponible pour le moment" })).toMatchObject({ texte: "Assistant indisponible pour le moment.", erreur: true });
    expect(messageAssistant(false, null, {}).texte).toBe("Réseau indisponible.");
  });
  it("la mémoire du navigateur garde les 40 derniers messages", () => {
    const m = Array.from({ length: 45 }, (_, i) => ({ auteur: "moi" as const, texte: String(i) }));
    expect(borner(m)).toHaveLength(40);
    expect(borner(m)[0].texte).toBe("5");
  });
});
