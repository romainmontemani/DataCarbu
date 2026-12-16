import { base } from "./base";
import { coutUsd, tronquer } from "./regles";

// Traçabilité de chaque appel d'outil et suivi du coût en jetons (garde-fous, ADR-011).
// Un échec d'écriture du journal ne bloque jamais la réponse : il est seulement affiché dans la console.

export async function tracerOutil(t: {
  run_id?: string; agent?: string; outil: string; entree: unknown; sortie?: unknown; duree_ms: number; ok: boolean; erreur?: string;
}) {
  await base().query(
    `INSERT INTO mastra.journal_outil (run_id, agent, outil, entree, sortie, duree_ms, ok, erreur)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [t.run_id ?? null, t.agent ?? null, t.outil, JSON.stringify(tronquer(t.entree)), JSON.stringify(tronquer(t.sortie)),
     t.duree_ms, t.ok, t.erreur ?? null],
  ).catch((e) => console.error("journal_outil :", e.message));
}

export async function tracerGeneration(g: {
  run_id?: string; agent: string; origine: "discussion" | "workflow" | "evaluation"; utilisateur?: string;
  etapes?: number; usage?: { inputTokens?: number; outputTokens?: number }; duree_ms: number; statut: string;
}) {
  await base().query(
    `INSERT INTO mastra.journal_generation (run_id, agent, origine, utilisateur, etapes, tokens_entree, tokens_sortie, cout_usd, duree_ms, statut)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [g.run_id ?? null, g.agent, g.origine, g.utilisateur ?? null, g.etapes ?? null, g.usage?.inputTokens ?? null,
     g.usage?.outputTokens ?? null, coutUsd(g.usage), g.duree_ms, g.statut],
  ).catch((e) => console.error("journal_generation :", e.message));
}

/** Nombre de questions posées aujourd'hui (plafond journalier). */
export async function questionsDuJour(): Promise<number> {
  const r = await base().query(
    "SELECT count(*)::int AS n FROM mastra.journal_generation WHERE origine = 'discussion' AND cree_le >= date_trunc('day', now())");
  return r.rows[0].n;
}
