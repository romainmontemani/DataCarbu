import type { NextRequest } from "next/server";
import { erreur } from "@/lib/api";
import { appelerAgents, utilisateur } from "@/lib/agents";

export const dynamic = "force-dynamic";

// POST /api/v1/assistant {message, fil?} : question à l'agent superviseur (réponse en 5 à 30 s)
export async function POST(req: NextRequest) {
  const u = await utilisateur(req);
  if (!u) return erreur("connexion requise", 401);
  const corps = await req.json().catch(() => null) as { message?: unknown; fil?: unknown } | null;
  if (typeof corps?.message !== "string" || corps.message.trim().length < 2 || corps.message.length > 1000)
    return erreur("message entre 2 et 1 000 caractères");
  const fil = typeof corps.fil === "string" && /^[\w-]{1,64}$/.test(corps.fil) ? corps.fil : undefined;
  return appelerAgents("/plateforme/discussion", { method: "POST", corps: { message: corps.message.trim(), fil, utilisateur: u } });
}
