import type { NextRequest } from "next/server";
import { erreur } from "@/lib/api";
import { appelerAgents, utilisateur } from "@/lib/agents";

export const dynamic = "force-dynamic";

// GET /api/v1/agents : catalogue des agents et outils, workflows, dernières traces, coût sur 30 jours, incidents
export async function GET(req: NextRequest) {
  if (!(await utilisateur(req))) return erreur("connexion requise", 401);
  return appelerAgents("/plateforme/tableau", { delaiMs: 15_000 });
}
