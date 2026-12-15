// Règles pures, sans accès à la base : testées par Vitest (tests/prix.test.ts).

export const CARBURANTS = ["Gazole", "E10", "SP95", "SP98", "E85", "GPLc"] as const;
export type Carburant = (typeof CARBURANTS)[number];

export const VALIDITE_JOURS = 14;          // INV-2 : un prix plus ancien n'est plus compté
export const PRIX_MIN = 0.3;               // INV-3 : prix plausibles, en €/L
export const PRIX_MAX = 4;

export function estCarburant(x: unknown): x is Carburant {
  return typeof x === "string" && (CARBURANTS as readonly string[]).includes(x);
}

/** Codes de département : 01-19, 21-95, 2A, 2B, 971-976. */
export function estDepartement(x: unknown): x is string {
  return typeof x === "string" && /^(0[1-9]|1\d|2[1-9]|[3-8]\d|9[0-5]|2A|2B|97[1-6])$/.test(x);
}

export function prixPlausible(p: number): boolean {
  return Number.isFinite(p) && p >= PRIX_MIN && p <= PRIX_MAX;
}

export function moyenne(v: number[]): number | null {
  if (v.length === 0) return null;
  return v.reduce((a, b) => a + b, 0) / v.length;
}

/** Seuils des quintiles : 4 bornes qui découpent les prix en 5 classes d'effectifs égaux. */
export function quintiles(prix: number[]): number[] {
  if (prix.length === 0) return [];
  const t = [...prix].sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map((q) => {
    const i = (t.length - 1) * q;
    const b = Math.floor(i);
    return t[b] + (t[Math.min(b + 1, t.length - 1)] - t[b]) * (i - b);
  });
}

/** Classe 0 (les moins chers) à 4 (les plus chers). */
export function classe(p: number, seuils: number[]): number {
  let k = 0;
  while (k < seuils.length && p > seuils[k]) k++;
  return k;
}

// Rampe séquentielle à une seule teinte (orange brûlé de la charte), du clair au foncé : plus foncé = plus cher.
export const RAMPE = ["#F3D3BC", "#E5A57A", "#D2763F", "#B8410A", "#7A2A05"] as const;

export const euros = (p: number | null | undefined, d = 3) =>
  p == null ? "—" : `${p.toFixed(d).replace(".", ",")} €`;
