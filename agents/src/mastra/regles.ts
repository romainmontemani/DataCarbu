import { TARIF_USD_PAR_MILLION } from "./config";

// Règles pures de l'assistant : testées par Vitest (tests/regles.test.ts).

/** Coût estimé d'une génération, en dollars, au tarif payant. */
export function coutUsd(usage: { inputTokens?: number; outputTokens?: number } | undefined): number {
  const e = usage?.inputTokens ?? 0, s = usage?.outputTokens ?? 0;
  return Math.round(((e * TARIF_USD_PAR_MILLION.entree + s * TARIF_USD_PAR_MILLION.sortie) / 1e6) * 1e6) / 1e6;
}

/** Nombres décimaux d'un texte, au format français ou anglais (« 1,968 € » → 1.968). */
export function nombresDecimaux(texte: string): number[] {
  return [...texte.matchAll(/(?<![\d.,])(\d{1,4})[.,](\d{1,3})(?![\d])/g)].map((m) => Number(`${m[1]}.${m[2]}`));
}

/** Tous les nombres d'une valeur JSON (résultats des outils). */
export function nombresJson(v: unknown, acc: number[] = []): number[] {
  if (typeof v === "number") acc.push(v);
  else if (typeof v === "string") acc.push(...nombresDecimaux(v));
  else if (Array.isArray(v)) v.forEach((x) => nombresJson(x, acc));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => nombresJson(x, acc));
  return acc;
}

/**
 * Vérification des nombres (ADR-007) : chaque prix ou montant décimal de la réponse doit se retrouver
 * dans les résultats des outils (à l'arrondi près) ou en être une différence simple. Le modèle rédige,
 * le code calcule : un nombre introuvable est signalé à l'utilisateur.
 */
export function verifierNombres(reponse: string, resultats: unknown[]): { ok: boolean; introuvables: number[] } {
  const sources = nombresJson(resultats);
  const proche = (a: number, b: number) => Math.abs(a - b) <= 0.0051 * Math.max(1, Math.abs(b) / 100);
  const introuvables = nombresDecimaux(reponse).filter((n) =>
    !sources.some((s) => proche(n, s) || proche(n, Math.abs(s) * 100))   // « 15,8 centimes » pour 0,158 €
    && !sources.some((a) => sources.some((b) => proche(n, Math.abs(a - b)) || proche(n, Math.abs(a - b) * 100))));
  return { ok: introuvables.length === 0, introuvables };
}

/** Tronque une valeur pour le journal (16 ko au plus). */
export function tronquer(v: unknown, max = 16_000): unknown {
  const s = JSON.stringify(v ?? null);
  return s.length <= max ? v : { tronque: true, debut: s.slice(0, max) };
}

// ---------- Surveillance de la collecte ----------

export type EtatCollecte = {
  dernier_prix: string | null;
  temps_reel: { fin: string; statut: string } | null;
  quotidien: { fin: string; statut: string } | null;
  passages_ok_1h: number;
};
export type Anomalie = { code: string; gravite: "attention" | "critique"; detail: string };

const minutesDepuis = (iso: string | null | undefined, maintenant: Date) =>
  iso ? (maintenant.getTime() - new Date(iso).getTime()) / 60_000 : Number.POSITIVE_INFINITY;

/**
 * Anomalies de la collecte (le flux officiel est chargé toutes les 10 minutes, le fichier annuel chaque jour à 7 h) :
 * flux arrêté ou en erreur, trop peu de passages dans l'heure, prix trop anciens, fichier annuel absent.
 */
export function anomaliesCollecte(e: EtatCollecte, maintenant: Date): Anomalie[] {
  const a: Anomalie[] = [];
  const tr = minutesDepuis(e.temps_reel?.fin, maintenant);
  if (tr > 60) a.push({ code: "flux_arrete", gravite: "critique", detail: `dernier passage du flux temps réel il y a ${Math.round(tr)} min` });
  else if (tr > 25) a.push({ code: "flux_en_retard", gravite: "attention", detail: `dernier passage du flux temps réel il y a ${Math.round(tr)} min` });
  if (e.temps_reel && e.temps_reel.statut !== "OK") a.push({ code: "flux_en_erreur", gravite: "critique", detail: `dernier passage : ${e.temps_reel.statut}` });
  if (e.passages_ok_1h < 3) a.push({ code: "passages_insuffisants", gravite: "attention", detail: `${e.passages_ok_1h} passage(s) réussi(s) dans l'heure, 6 attendus` });
  const px = minutesDepuis(e.dernier_prix, maintenant);
  if (px > 36 * 60) a.push({ code: "prix_anciens", gravite: "critique", detail: `prix le plus récent : il y a ${Math.round(px / 60)} h` });
  const q = minutesDepuis(e.quotidien?.fin, maintenant);
  if (q > 26 * 60) a.push({ code: "fichier_annuel_absent", gravite: "attention", detail: `dernier chargement du fichier annuel il y a ${Math.round(q / 60)} h` });
  if (e.quotidien && e.quotidien.statut === "ERREUR") a.push({ code: "fichier_annuel_en_erreur", gravite: "attention", detail: "dernier chargement du fichier annuel en erreur" });
  return a;
}

// ---------- Rapport hebdomadaire ----------

export type IndicateurRegion = {
  region: string; nom: string; carburant: string; stations: number; prix_moyen: number;
  ecart_national: number; part_prix_anciens: number; part_ruptures: number;
  /** Taux nationaux du même carburant (pondérés par le nombre de stations), ajoutés par tauxNationaux */
  ruptures_nationales?: number; prix_anciens_nationaux?: number;
};

/** Ajoute à chaque ligne les taux nationaux de son carburant : une région n'est anormale que par rapport au pays. */
export function tauxNationaux(lignes: IndicateurRegion[]): IndicateurRegion[] {
  const t = new Map<string, { n: number; r: number; a: number }>();
  for (const l of lignes) {
    const x = t.get(l.carburant) ?? { n: 0, r: 0, a: 0 };
    x.n += l.stations; x.r += l.part_ruptures * l.stations; x.a += l.part_prix_anciens * l.stations;
    t.set(l.carburant, x);
  }
  return lignes.map((l) => {
    const x = t.get(l.carburant)!;
    return { ...l, ruptures_nationales: x.n ? x.r / x.n : 0, prix_anciens_nationaux: x.n ? x.a / x.n : 0 };
  });
}

const SURCROIT = 1.5;   // une part n'est signalée que si elle dépasse 1,5 fois la part nationale du même carburant

/**
 * Anomalies d'une région : prix éloigné de la moyenne nationale, prix trop anciens, ruptures fréquentes.
 * Parts : seuil absolu ET au-dessus de 1,5 × le taux national (sinon c'est un phénomène national, pas régional).
 */
export function anomaliesRegion(lignes: IndicateurRegion[]): { region: string; nom: string; anomalies: string[] } {
  const anomalies: string[] = [];
  const pct = (x: number) => Math.round(x * 100);
  for (const l of lignes) {
    if (l.stations < 5) continue;                                       // trop peu de stations pour conclure
    if (Math.abs(l.ecart_national) >= 0.05)
      anomalies.push(`${l.carburant} : ${l.ecart_national > 0 ? "+" : ""}${(l.ecart_national * 100).toFixed(1).replace(".", ",")} centimes par rapport à la moyenne nationale`);
    const an = l.prix_anciens_nationaux ?? 0, rn = l.ruptures_nationales ?? 0;
    if (l.part_prix_anciens >= 0.3 && l.part_prix_anciens >= SURCROIT * an)
      anomalies.push(`${l.carburant} : ${pct(l.part_prix_anciens)} % des prix ont plus de 7 jours (France : ${pct(an)} %)`);
    if (l.part_ruptures >= 0.1 && l.part_ruptures >= SURCROIT * rn)
      anomalies.push(`${l.carburant} : ${pct(l.part_ruptures)} % des stations en rupture (France : ${pct(rn)} %)`);
  }
  return { region: lignes[0]?.region ?? "", nom: lignes[0]?.nom ?? "", anomalies };
}

/**
 * Erreur de quota du fournisseur du modèle (HTTP 429 de Groq), éventuellement enveloppée par Mastra.
 * Renvoie le délai annoncé (« 14m24s ») s'il est lisible, sinon null si ce n'est pas un quota.
 */
export function quotaModele(e: unknown): { attente: string | null } | null {
  const textes: string[] = [];
  for (let x: unknown = e, i = 0; x && i < 5; i++) {
    const o = x as { message?: unknown; statusCode?: unknown; responseBody?: unknown; cause?: unknown };
    if (typeof o.message === "string") textes.push(o.message);
    if (typeof o.responseBody === "string") textes.push(o.responseBody);
    if (o.statusCode === 429) textes.push("rate limit");
    x = o.cause;
  }
  const t = textes.join(" ");
  if (!/rate limit|rate_limit_exceeded|\b429\b/i.test(t)) return null;
  const m = t.match(/try again in ((?:\d+h)?(?:\d+m)?[\d.]+s)/i);
  return { attente: m ? m[1].replace(/\.\d+s$/, "s").replace("h", " h ").replace("m", " min ").replace(/s$/, " s").replace(/\s+/g, " ").trim() : null };
}

/** Plafond journalier de questions : 0 (ou une valeur invalide) signifie sans limite. */
export function plafondAtteint(questionsDuJour: number, plafond: number): boolean {
  return Number.isFinite(plafond) && plafond > 0 && questionsDuJour >= plafond;
}

/** Erreur passagère d'une source (5xx, délai dépassé, réseau) : une nouvelle tentative a des chances de réussir. */
export class ErreurPassagere extends Error {}

/** Relance `fn` après une pause tant que l'erreur est passagère (2 essais en tout par défaut). Les autres erreurs remontent tout de suite. */
export async function avecReprise<T>(fn: () => Promise<T>, essais = 2, pauseMs = 800): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (!(e instanceof ErreurPassagere) || i >= essais) throw e;
      await new Promise((r) => setTimeout(r, pauseMs));
    }
  }
}
