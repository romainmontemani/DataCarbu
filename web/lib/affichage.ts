// Formats d'affichage communs (charte : dates 15/12/2026, prix 1,968 €). Fonctions pures, testées.
import type { Ouverture } from "./geo";

const PARIS = "Europe/Paris";

/** « 15/12/2026 » */
export function dateCourte(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("fr-FR", { timeZone: PARIS });
}

/** « 15/12/2026 à 14:05 » */
export function dateHeure(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const h = d.toLocaleTimeString("fr-FR", { timeZone: PARIS, hour: "2-digit", minute: "2-digit" });
  return `${dateCourte(iso)} à ${h}`;
}

/** « 331,80 € » (montants) */
export function montant(x: number | null | undefined): string {
  if (x == null) return "—";
  return `${x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/** « 2,4 km » */
export function km(x: number): string {
  return `${x.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`;
}

/** Mot + pictogramme : l'état n'est jamais porté par la seule couleur (INV-8). */
export const OUVERTURE: Record<Ouverture, { mot: string; picto: string }> = {
  ouverte: { mot: "Ouverte", picto: "●" },
  fermee: { mot: "Fermée à cette heure", picto: "○" },
  inconnu: { mot: "Horaires inconnus", picto: "?" },
};

export const TENDANCE: Record<"stable" | "hausse" | "baisse", { mot: string; picto: string }> = {
  stable: { mot: "Stable", picto: "→" },
  hausse: { mot: "Hausse", picto: "↗" },
  baisse: { mot: "Baisse", picto: "↘" },
};

/** « 15,8 cts » : écart de prix au litre, toujours positif quand on économise. */
export function centimes(x: number | null | undefined): string {
  if (x == null) return "—";
  return `${(x * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} cts`;
}

/** Département d'une recherche d'adresse (« 69 », « 2A », « 971 ») ou « FR » à défaut. */
export function zoneDeLieu(dep: string | null | undefined): string {
  return dep && /^(\d{2,3}|2[AB])$/.test(dep) ? dep : "FR";
}
