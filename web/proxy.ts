import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

// Gestion d'accès : la plateforme est ouverte aux clients, pas au monde entier.
// - Pages et API : session Better Auth obligatoire (comptes créés par l'équipe).
// - API /api/v1 : le service agents (réseau interne) passe avec la clé PLATEFORME_CLE.
// - Libres : la page de connexion et les routes de Better Auth.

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
  if (api && pathname.startsWith("/api/v1/") && cleInterneValide(req)) return NextResponse.next();
  const session = await auth().api.getSession({ headers: req.headers }).catch(() => null);
  if (session) return NextResponse.next();
  if (api) return NextResponse.json({ erreur: "connexion requise" }, { status: 401 });
  const url = new URL("/connexion", req.url);
  if (pathname !== "/") url.searchParams.set("suite", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!connexion|api/auth|_next/static|_next/image|favicon.ico).*)"],
};
