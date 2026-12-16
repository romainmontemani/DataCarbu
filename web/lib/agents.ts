import "server-only";
import { NextResponse } from "next/server";
import { auth } from "./auth";
export { COOKIE_VISITEUR, visiteur } from "./visiteur";

// Passerelle vers le service agents (Mastra), joignable seulement sur le réseau interne.
// Le navigateur ne lui parle jamais directement ; seul l'identifiant interne de l'utilisateur est transmis.

export const assistantActif = () => process.env.ASSISTANT_ACTIF !== "false";

export async function utilisateur(req: Request): Promise<string | null> {
  const s = await auth().api.getSession({ headers: req.headers }).catch(() => null);
  return s?.user.id ?? null;
}


export async function appelerAgents(chemin: string, init: { method?: string; corps?: unknown; delaiMs?: number } = {}) {
  if (!assistantActif()) return NextResponse.json({ erreur: "assistant désactivé" }, { status: 503 });
  if (!process.env.AGENTS_URL || !process.env.AGENTS_CLE) return NextResponse.json({ erreur: "assistant non configuré" }, { status: 503 });
  try {
    const r = await fetch(new URL(chemin, process.env.AGENTS_URL), {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${process.env.AGENTS_CLE}`, "Content-Type": "application/json" },
      body: init.corps === undefined ? undefined : JSON.stringify(init.corps),
      signal: AbortSignal.timeout(init.delaiMs ?? 90_000),
    });
    const j = await r.json().catch(() => ({ erreur: "réponse illisible de l'assistant" }));
    return NextResponse.json(j, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("agents", chemin, e);
    return NextResponse.json({ erreur: "assistant indisponible pour le moment" }, { status: 503 });
  }
}

/** Workflows que le site peut lancer à la demande (en plus de leur calendrier). */
export const WORKFLOWS_LANCABLES = ["surveillance_collecte", "rapport_hebdomadaire"] as const;
