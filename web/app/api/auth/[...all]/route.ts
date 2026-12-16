import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Connexion, déconnexion, session (Better Auth). L'inscription est désactivée.
export const dynamic = "force-dynamic";
export const { GET, POST } = toNextJsHandler((req: Request) => auth().handler(req));
