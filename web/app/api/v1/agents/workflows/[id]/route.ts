import type { NextRequest } from "next/server";
import { erreur } from "@/lib/api";
import { appelerAgents, utilisateur, WORKFLOWS_LANCABLES } from "@/lib/agents";

export const dynamic = "force-dynamic";

// POST /api/v1/agents/workflows/rapport_hebdomadaire : lance un workflow maintenant (sinon il suit son calendrier).
// Le rapport s'arrête ensuite sur « Actions à valider » : rien n'est envoyé sans décision humaine.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await utilisateur(req))) return erreur("connexion requise", 401);
  const { id } = await ctx.params;
  if (!(WORKFLOWS_LANCABLES as readonly string[]).includes(id)) return erreur("workflow inconnu", 404);
  return appelerAgents(`/plateforme/workflows/${id}/lancer`, { method: "POST", corps: {}, delaiMs: 120_000 });
}
