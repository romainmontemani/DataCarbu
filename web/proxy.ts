import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { estProtege } from "@/lib/acces";

// Gestion d'accès (ADR-012) : le site est public ; seuls les écrans de l'équipe demandent une session.
// - Publics : prix, carte, autour d'une adresse, simulateur, assistant, et l'API de lecture /api/v1.
// - Équipe (session Better Auth, comptes créés par l'équipe) : écran Agents, actions à valider, et leurs API.
// - API /api/v1 : le service agents (réseau interne) passe partout avec la clé PLATEFORME_CLE.

function cleInterneValide(req: NextRequest): boolean {
  const attendue = process.env.PLATEFORME_CLE;
  const recue = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(attendue ?? ""), r = Buffer.from(recue);
  if (!attendue || a.length !== r.length) return false;   // longueurs en octets : timingSafeEqual l'exige
  return timingSafeEqual(r, a);
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const api = pathname.startsWith("/api/");
  if (!estProtege(pathname)) return NextResponse.next();
  if (api && pathname.startsWith("/api/v1/") && cleInterneValide(req)) return NextResponse.next();
  const session = await auth().api.getSession({ headers: req.headers }).catch(() => null);
  if (session) return NextResponse.next();
  if (api) return NextResponse.json({ erreur: "connexion requise" }, { status: 401 });
  const url = new URL("/connexion", req.url);
  url.searchParams.set("suite", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!connexion|api/auth|_next/static|_next/image|favicon.ico).*)"],
};
