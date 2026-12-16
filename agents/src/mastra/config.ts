import { createGroq } from "@ai-sdk/groq";

// Réglages et garde-fous de l'assistant (ADR-011). Les valeurs viennent de l'environnement, jamais du dépôt.
export const env = (nom: string, defaut?: string): string => {
  const v = process.env[nom] ?? defaut;
  if (v === undefined) throw new Error(`variable d'environnement manquante : ${nom}`);
  return v;
};

const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });
export const modele = () => groq(env("GROQ_MODELE", "openai/gpt-oss-120b"));

/** Nombre maximal d'étapes (appels au modèle) par agent et par demande. */
export const ETAPES_MAX = { superviseur: 8, specialiste: 5, unique: 8 } as const;

/** Plafond journalier de questions, tous visiteurs confondus (ADR-008) ; 0 = sans limite (site public, ADR-012). */
export const QUESTIONS_PAR_JOUR = Number(process.env.QUESTIONS_PAR_JOUR ?? 0);

/** Tarif payant de Groq pour gpt-oss-120b, en dollars par million de jetons (suivi du coût, même en offre gratuite). */
export const TARIF_USD_PAR_MILLION = {
  entree: Number(process.env.TARIF_ENTREE_USD ?? 0.15),
  sortie: Number(process.env.TARIF_SORTIE_USD ?? 0.6),
};
