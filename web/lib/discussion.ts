// Discussion avec l'assistant : transformation pure d'une réponse du service agents en message affiché (testée).

export type Message = { auteur: "moi" | "assistant"; texte: string; note?: string; action?: boolean; erreur?: boolean };
export type ReponseAssistant = {
  texte?: string; fil?: string; statut?: string; verification?: { ok: boolean };
  mesures?: { duree_ms: number }; erreur?: string;
};

export const EXEMPLES = [
  "Où faire le plein de gazole le moins cher près de la place Bellecour à Lyon ?",
  "Le prix du gazole va-t-il baisser cette semaine en Gironde ?",
  "Préviens-moi si le gazole passe sous 1,60 € dans le Rhône.",
];

export const AVERTISSEMENT_CHIFFRE = "Attention : un chiffre de cette réponse n’a pas été retrouvé dans les données ; vérifiez-le.";

/** Message de l'assistant à partir de la réponse HTTP (ok = statut 2xx). */
export function messageAssistant(ok: boolean, statut: number | null, j: ReponseAssistant): Message {
  if (!ok || j.erreur) {
    const brut = j.erreur ?? (statut === 429 ? "quota de questions atteint" : statut ? `erreur ${statut}` : "réseau indisponible");
    const texte = brut.charAt(0).toUpperCase() + brut.slice(1) + (/[.!?]$/.test(brut) ? "" : ".");
    const note = statut === 429 ? "Les autres écrans restent utilisables." : "Réessayez dans un instant.";
    return { auteur: "assistant", texte, note, erreur: true };
  }
  const notes: string[] = [];
  if (j.verification && !j.verification.ok) notes.push(AVERTISSEMENT_CHIFFRE);
  if (j.mesures) notes.push(`Réponse en ${(j.mesures.duree_ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`);
  return { auteur: "assistant", texte: j.texte?.trim() || "…", note: notes.join(" · ") || undefined, action: j.statut === "en_attente_validation" };
}

/** Garde au plus les 40 derniers messages en mémoire du navigateur. */
export const borner = (m: Message[], max = 40) => (m.length > max ? m.slice(-max) : m);
