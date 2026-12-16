import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";

// Comptes clients (ADR-009) : créés par l'équipe (scripts/creer_compte.ts), jamais d'inscription libre.
// Tables dans le schéma auth, rôle datacarbu_auth (migration 004) : le site lui-même reste en lecture seule sur public.
const g = globalThis as unknown as { __auth?: ReturnType<typeof creer> };

function creer() {
  return betterAuth({
    appName: "Plein Carbu",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: new Pool({ connectionString: process.env.DATABASE_URL_AUTH, max: 3, options: "-c search_path=auth" }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, window: 60, max: 20 },
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  });
}

export const auth = () => (g.__auth ??= creer());
