import { env } from "./config";

// Client de l'API REST de la plateforme (lecture seule). Les règles métier (14 jours, 0,30–4,00 €,
// stations fermées, ruptures, horaires) restent à un seul endroit : web/lib/donnees.ts.
export async function lirePlateforme<T>(chemin: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const url = new URL(`/api/v1/${chemin}`, env("PLATEFORME_URL"));
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${env("PLATEFORME_CLE")}`, Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  const corps = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`plateforme ${chemin} : ${(corps as { erreur?: string }).erreur ?? `HTTP ${r.status}`}`);
  return corps as T;
}
