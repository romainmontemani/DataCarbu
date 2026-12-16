import type { NextRequest } from "next/server";
import { erreur } from "@/lib/api";
import { appelerAgents, utilisateur } from "@/lib/agents";

export const dynamic = "force-dynamic";

// GET /api/v1/actions?statut=en_attente|toutes : actions proposées par les agents et les workflows
export async function GET(req: NextRequest) {
  if (!(await utilisateur(req))) return erreur("connexion requise", 401);
  const statut = req.nextUrl.searchParams.get("statut") ?? "en_attente";
  if (!["en_attente", "toutes"].includes(statut)) return erreur("statut : en_attente ou toutes");
  return appelerAgents(`/plateforme/actions?statut=${statut}`);
}
