import { env } from "./config";
import { avecReprise, ErreurPassagere } from "./regles";

// Client de l'API REST de la plateforme (lecture seule). Les règles métier (14 jours, 0,30–4,00 €,
// stations fermées, ruptures, horaires) restent à un seul endroit : web/lib/donnees.ts.
export async function lirePlateforme<T>(chemin: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const url = new URL(`/api/v1/${chemin}`, env("PLATEFORME_URL"));
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  // Une source passagèrement indisponible (géocodeur de l'État, délai dépassé) est relancée une fois (évaluation Q1).
  return avecReprise(async () => {
    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${env("PLATEFORME_CLE")}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    }).catch((e) => { throw new ErreurPassagere(`plateforme ${chemin} : ${e instanceof Error ? e.message : e}`); });
    const corps = await r.json().catch(() => ({}));
    if (!r.ok) {
      const message = `plateforme ${chemin} : ${(corps as { erreur?: string }).erreur ?? `HTTP ${r.status}`}`;
      throw r.status >= 500 ? new ErreurPassagere(message) : new Error(message);
    }
    return corps as T;
  });
}
