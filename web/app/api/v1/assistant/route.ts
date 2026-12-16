import type { NextRequest } from "next/server";
import { erreur } from "@/lib/api";
import { appelerAgents, utilisateur } from "@/lib/agents";
import { COOKIE_VISITEUR, visiteur } from "@/lib/visiteur";

export const dynamic = "force-dynamic";

// POST /api/v1/assistant {message, fil?} : question à l'agent superviseur (réponse en 5 à 30 s).
// Public (ADR-012) : un visiteur sans compte reçoit un identifiant anonyme, gardé dans un cookie.
export async function POST(req: NextRequest) {
  const compte = await utilisateur(req);
  const anonyme = compte ? null : visiteur(req.cookies.get(COOKIE_VISITEUR)?.value);
  const u = compte ?? anonyme!.id;
  const corps = await req.json().catch(() => null) as { message?: unknown; fil?: unknown } | null;
  if (typeof corps?.message !== "string" || corps.message.trim().length < 2 || corps.message.length > 1000)
    return erreur("message entre 2 et 1 000 caractères");
  const fil = typeof corps.fil === "string" && /^[\w-]{1,64}$/.test(corps.fil) ? corps.fil : undefined;
  const reponse = await appelerAgents("/plateforme/discussion", { method: "POST", corps: { message: corps.message.trim(), fil, utilisateur: u } });
  if (anonyme?.nouveau)
    reponse.cookies.set(COOKIE_VISITEUR, anonyme.id, {
      httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", path: "/api/v1/assistant", maxAge: 60 * 60 * 24 * 30,
    });
  return reponse;
}
