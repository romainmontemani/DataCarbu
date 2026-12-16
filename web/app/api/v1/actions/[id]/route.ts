import type { NextRequest } from "next/server";
import { erreur } from "@/lib/api";
import { appelerAgents, utilisateur } from "@/lib/agents";

export const dynamic = "force-dynamic";

// POST /api/v1/actions/12 {decision: "valider" | "refuser"} : validation humaine d'une action proposée
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const u = await utilisateur(req);
  if (!u) return erreur("connexion requise", 401);
  const { id } = await ctx.params;
  if (!/^\d{1,10}$/.test(id)) return erreur("action invalide");
  const corps = await req.json().catch(() => null) as { decision?: unknown } | null;
  if (corps?.decision !== "valider" && corps?.decision !== "refuser") return erreur("décision : valider ou refuser");
  return appelerAgents(`/plateforme/actions/${id}`, { method: "POST", corps: { decision: corps.decision, par: u } });
}
