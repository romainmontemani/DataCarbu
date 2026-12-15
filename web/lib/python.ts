// Passerelle vers le service Python (etl/app_flotte) qui calcule les graphiques en temps réel.
// Seules ces routes et ces paramètres passent : le navigateur ne parle jamais directement à Python.

export const ROUTES_PYTHON = ["direct", "historique", "previsions", "diagnostic", "etat"] as const;
const PARAMETRES = ["carburant", "dep", "periode"] as const;

export function urlPython(base: string, chemin: string[], recherche: URLSearchParams): string | null {
  if (chemin.length !== 1 || !(ROUTES_PYTHON as readonly string[]).includes(chemin[0])) return null;
  const q = new URLSearchParams();
  for (const p of PARAMETRES) {
    const v = recherche.get(p);
    if (v && /^[A-Za-z0-9]{1,10}$/.test(v)) q.set(p, v);
  }
  const s = q.toString();
  return `${base.replace(/\/+$/, "")}/api/${chemin[0]}${s ? `?${s}` : ""}`;
}
