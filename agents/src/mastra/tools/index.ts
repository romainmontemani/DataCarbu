import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { base } from "../base";
import { tracerOutil } from "../journal";
import { lirePlateforme } from "../plateforme";

// Les outils de l'assistant (ADR-011). Tous en lecture seule, sauf preparer_alerte, qui ne s'exécute
// qu'après validation humaine (requireApproval). Chaque appel est tracé dans mastra.journal_outil.

const CARBURANT = z.enum(["Gazole", "E10", "SP95", "SP98", "E85", "GPLc"]).describe("Carburant");
const ZONE = z.string().regex(/^(FR|0[1-9]|1\d|2[1-9]|[3-8]\d|9[0-5]|2A|2B|97[1-6])$/)
  .describe("« FR » pour la France, ou un code de département (« 69 », « 2A »)");
const POSITION = {
  lat: z.number().min(-22).max(52).describe("Latitude (degrés décimaux)"),
  lon: z.number().min(-64).max(56).describe("Longitude (degrés décimaux)"),
  rayon_km: z.number().positive().max(50).describe("Rayon de recherche en km : 10 si l'utilisateur ne précise pas (50 au plus)"),
};
const PRIX = z.object({ carburant: CARBURANT, prix: z.number().describe("€/L"), maj: z.string().describe("Date de mise à jour"), rupture: z.boolean() });
const OUVERTURE = z.enum(["ouverte", "fermee", "inconnu"]);

type Ctx = { agent?: { agentId?: string; runId?: string }; requestContext?: { get: (k: string) => unknown } };

/** Identifiant de la demande (posé par la route de discussion), sinon celui du run : relie les appels des sous-agents. */
const demande = (c: Ctx | undefined) => (c?.requestContext?.get("demande") as string | undefined) ?? c?.agent?.runId;

/** Exécute un outil en le traçant : entrée, sortie, durée, succès ou erreur. */
async function trace<T>(outil: string, entree: unknown, ctx: unknown, f: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  const c = ctx as Ctx | undefined;
  try {
    const sortie = await f();
    await tracerOutil({ outil, entree, sortie, duree_ms: Date.now() - t0, ok: true, agent: c?.agent?.agentId, run_id: demande(c) });
    return sortie;
  } catch (e) {
    const erreur = e instanceof Error ? e.message : String(e);
    await tracerOutil({ outil, entree, duree_ms: Date.now() - t0, ok: false, erreur, agent: c?.agent?.agentId, run_id: demande(c) });
    throw e;
  }
}

export const geocoderAdresse = createTool({
  id: "geocoder_adresse",
  description: "Convertit une adresse, une ville ou un lieu français en coordonnées (latitude, longitude). "
    + "À appeler avant toute recherche de stations quand l'utilisateur donne un lieu plutôt qu'une position.",
  inputSchema: z.object({ adresse: z.string().min(3).max(200).describe("Adresse ou lieu, par exemple « Part-Dieu, Lyon »") }),
  outputSchema: z.object({
    lieux: z.array(z.object({ libelle: z.string(), lat: z.number(), lon: z.number(), score: z.number(), departement: z.string().nullable() })),
  }),
  execute: async (entree, ctx) => trace("geocoder_adresse", entree, ctx, async () => {
    const r = await lirePlateforme<{ lieux: { libelle: string; lat: number; lon: number; score: number; departement: string | null }[] }>(
      "geocoder", { adresse: entree.adresse });
    return { lieux: r.lieux.map(({ libelle, lat, lon, score, departement }) => ({ libelle, lat, lon, score, departement })) };
  }),
});

export const stationsProches = createTool({
  id: "stations_proches",
  description: "Liste les stations autour d'une position, avec la distance, le dernier prix valide de chaque carburant "
    + "et sa date de mise à jour, les ruptures et l'ouverture à l'heure actuelle. 20 stations au plus, les plus proches d'abord.",
  inputSchema: z.object(POSITION),
  outputSchema: z.object({
    reference: z.string().describe("Date du prix le plus récent en base"),
    stations: z.array(z.object({
      id: z.number(), adresse: z.string(), ville: z.string(), distance_km: z.number(),
      ouverture: OUVERTURE, prix: z.array(PRIX),
    })),
  }),
  execute: async (entree, ctx) => trace("stations_proches", entree, ctx, async () => {
    const r = await lirePlateforme<{ reference: string; stations: { id: number; adresse: string; ville: string; distance_km: number; ouverture: "ouverte" | "fermee" | "inconnu"; prix: z.infer<typeof PRIX>[] }[] }>(
      "stations/proches", { lat: entree.lat, lon: entree.lon, rayon: entree.rayon_km });
    return {
      reference: r.reference,
      stations: r.stations.slice(0, 20).map(({ id, adresse, ville, distance_km, ouverture, prix }) => ({ id, adresse, ville, distance_km, ouverture, prix })),
    };
  }),
});

export const stationMoinsChere = createTool({
  id: "station_moins_chere",
  description: "Trouve la station la moins chère pour un carburant dans un rayon, à un instant donné (maintenant par défaut). "
    + "Exclut les ruptures, les fermetures temporaires et les stations fermées à cette heure. Donne aussi la moyenne de la zone.",
  inputSchema: z.object({
    ...POSITION, carburant: CARBURANT,
    moment: z.string().describe("« maintenant », ou l'instant du plein en ISO 8601, heure de Paris (« 2027-01-04T08:00 »)"),
  }),
  outputSchema: z.object({
    reference: z.string(), carburant: CARBURANT, moyenne_zone: z.number().nullable(), stations_comparees: z.number(),
    exclues: z.object({ rupture: z.number(), fermeture_temporaire: z.number(), fermee_a_cette_heure: z.number() }),
    meilleure: z.object({ id: z.number(), adresse: z.string(), ville: z.string(), distance_km: z.number(), prix: z.number(), maj: z.string(), ouverture: OUVERTURE }).nullable(),
    suivantes: z.array(z.object({ id: z.number(), adresse: z.string(), ville: z.string(), distance_km: z.number(), prix: z.number() })),
  }),
  execute: async (entree, ctx) => trace("station_moins_chere", entree, ctx, async () => {
    type S = { id: number; adresse: string; ville: string; distance_km: number; prix_carburant: number; maj: string; ouverture: "ouverte" | "fermee" | "inconnu" };
    const r = await lirePlateforme<{ reference: string; carburant: z.infer<typeof CARBURANT>; moyenne_zone: number | null; stations_comparees: number;
      exclues: { rupture: number; fermeture_temporaire: number; fermee_a_cette_heure: number }; meilleure: S | null; suivantes: S[] }>(
      "stations/moins-chere", { lat: entree.lat, lon: entree.lon, rayon: entree.rayon_km, carburant: entree.carburant, moment: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(entree.moment) ? entree.moment : undefined });
    const court = (s: S) => ({ id: s.id, adresse: s.adresse, ville: s.ville, distance_km: s.distance_km, prix: s.prix_carburant });
    return {
      reference: r.reference, carburant: r.carburant, moyenne_zone: r.moyenne_zone, stations_comparees: r.stations_comparees, exclues: r.exclues,
      meilleure: r.meilleure ? { ...court(r.meilleure), maj: r.meilleure.maj, ouverture: r.meilleure.ouverture } : null,
      suivantes: r.suivantes.map(court),
    };
  }),
});

export const prixTempsReel = createTool({
  id: "prix_temps_reel",
  description: "Donne les prix actuels d'une station précise (identifiant officiel), mis à jour toutes les 10 minutes "
    + "depuis le flux officiel, avec ses horaires, son ouverture maintenant et ses ruptures.",
  inputSchema: z.object({ id_station: z.number().int().describe("Identifiant officiel de la station (8 chiffres)") }),
  outputSchema: z.object({
    reference: z.string(), id: z.number(), adresse: z.string(), ville: z.string(), horaires: z.string().nullable(),
    ouverture_maintenant: OUVERTURE, fermeture_temporaire: z.boolean(), prix: z.array(PRIX),
  }),
  execute: async (entree, ctx) => trace("prix_temps_reel", entree, ctx, async () => {
    const r = await lirePlateforme<{ reference: string; id: number; adresse: string; ville: string; horaires: string | null;
      ouverture_maintenant: "ouverte" | "fermee" | "inconnu"; fermeture_temporaire: boolean; prix: z.infer<typeof PRIX>[] }>(`stations/${entree.id_station}`);
    const { reference, id, adresse, ville, horaires, ouverture_maintenant, fermeture_temporaire, prix } = r;
    return { reference, id, adresse, ville, horaires, ouverture_maintenant, fermeture_temporaire, prix };
  }),
});

export const lirePrevisions = createTool({
  id: "lire_previsions",
  description: "Lit la prévision à 7 jours du prix moyen d'un carburant pour la France ou un département, avec la tendance : "
    + "« stable » quand la variation prévue est plus petite que l'erreur du modèle (on ne conseille alors pas d'attendre).",
  inputSchema: z.object({ carburant: CARBURANT, zone: ZONE }),
  outputSchema: z.object({
    carburant: CARBURANT, zone: z.string(),
    lignes: z.array(z.object({
      date_cible: z.string(), horizon_jours: z.number(), prix_prevu: z.number(), prix_dernier: z.number().nullable(),
      date_donnees: z.string(), variation: z.number().nullable(), tendance: z.enum(["stable", "hausse", "baisse"]),
      mae_centimes: z.number().describe("Erreur moyenne du modèle, en centimes"),
    })),
  }),
  execute: async (entree, ctx) => trace("lire_previsions", entree, ctx, async () => {
    const r = await lirePlateforme<{ carburant: z.infer<typeof CARBURANT>; zone: string; lignes: { date_cible: string; horizon_jours: number; prix_prevu: number;
      prix_dernier: number | null; date_donnees: string; variation: number | null; tendance: "stable" | "hausse" | "baisse"; mae_centimes: number }[] }>(
      "previsions", { carburant: entree.carburant, zone: entree.zone });
    return { carburant: r.carburant, zone: r.zone, lignes: r.lignes.map(({ date_cible, horizon_jours, prix_prevu, prix_dernier, date_donnees, variation, tendance, mae_centimes }) =>
      ({ date_cible, horizon_jours, prix_prevu, prix_dernier, date_donnees, variation, tendance, mae_centimes })) };
  }),
});

export const historiquePrix = createTool({
  id: "historique_prix",
  description: "Historique du prix moyen journalier d'un carburant (France ou département) sur 90 jours ou un an : "
    + "renvoie le premier et le dernier point, le minimum, le maximum et un point par semaine.",
  inputSchema: z.object({ carburant: CARBURANT, zone: ZONE, periode: z.enum(["90", "365"]).describe("Nombre de jours : 90 si l'utilisateur ne précise pas") }),
  outputSchema: z.object({
    carburant: CARBURANT, zone: z.string(),
    debut: z.object({ jour: z.string(), prix: z.number() }).nullable(), fin: z.object({ jour: z.string(), prix: z.number() }).nullable(),
    minimum: z.object({ jour: z.string(), prix: z.number() }).nullable(), maximum: z.object({ jour: z.string(), prix: z.number() }).nullable(),
    hebdomadaire: z.array(z.object({ jour: z.string(), prix: z.number() })),
  }),
  execute: async (entree, ctx) => trace("historique_prix", entree, ctx, async () => {
    const r = await lirePlateforme<{ dates: string[]; national: (number | null)[]; departement?: (number | null)[] }>(
      "python/historique", { carburant: entree.carburant, dep: entree.zone === "FR" ? undefined : entree.zone, periode: entree.periode });
    const serie = entree.zone === "FR" ? r.national : (r.departement ?? []);
    const points = r.dates.map((jour, i) => ({ jour, prix: serie[i] ?? null }))
      .filter((p): p is { jour: string; prix: number } => typeof p.prix === "number")
      .map((p) => ({ jour: p.jour.slice(0, 10), prix: Math.round(p.prix * 1000) / 1000 }));
    const tri = [...points].sort((a, b) => a.prix - b.prix);
    return {
      carburant: entree.carburant, zone: entree.zone,
      debut: points[0] ?? null, fin: points.at(-1) ?? null, minimum: tri[0] ?? null, maximum: tri.at(-1) ?? null,
      hebdomadaire: points.filter((_, i) => (points.length - 1 - i) % 7 === 0),
    };
  }),
});

export const etatDesDonnees = createTool({
  id: "etat_des_donnees",
  description: "Fraîcheur des données : date du dernier prix en base, dernier passage du flux temps réel et du fichier annuel, "
    + "nombre de passages réussis dans l'heure. À citer quand l'utilisateur doute de la fraîcheur d'un prix.",
  inputSchema: z.object({}),
  outputSchema: z.object({
    dernier_prix: z.string().nullable(),
    temps_reel: z.object({ fin: z.string(), statut: z.string() }).nullable(),
    quotidien: z.object({ fin: z.string(), statut: z.string() }).nullable(),
    passages_ok_1h: z.number(),
  }),
  execute: async (entree, ctx) => trace("etat_des_donnees", entree, ctx, () =>
    lirePlateforme<{ dernier_prix: string | null; temps_reel: { fin: string; statut: string } | null; quotidien: { fin: string; statut: string } | null; passages_ok_1h: number }>("etat")),
});

export const simulerEconomies = createTool({
  id: "simuler_economies",
  description: "Calcule l'économie d'une flotte de N véhicules qui fait le plein à la station la moins chère du rayon "
    + "plutôt qu'au prix moyen de la zone : litres par mois, économie par litre, par mois et par an.",
  inputSchema: z.object({
    ...POSITION, carburant: CARBURANT,
    vehicules: z.number().int().min(1).max(10000).describe("Nombre de véhicules"),
    km_par_mois: z.number().min(0).max(50000).describe("Kilomètres par véhicule et par mois : 3000 si non précisé"),
    conso_l_100: z.number().min(1).max(60).describe("Consommation en L/100 km : 7 si non précisée"),
  }),
  outputSchema: z.object({
    station: z.object({ id: z.number(), adresse: z.string(), ville: z.string(), distance_km: z.number() }).nullable(),
    simulation: z.object({ litres_par_mois: z.number(), prix_reference: z.number(), prix_choisi: z.number(), economie_par_litre: z.number(),
      economie_mensuelle: z.number(), economie_annuelle: z.number() }).nullable(),
  }),
  execute: async (entree, ctx) => trace("simuler_economies", entree, ctx, async () => {
    const r = await lirePlateforme<{ station?: { id: number; adresse: string; ville: string; distance_km: number }; simulation: null | {
      litres_par_mois: number; prix_reference: number; prix_choisi: number; economie_par_litre: number; economie_mensuelle: number; economie_annuelle: number } }>(
      "simulateur", { lat: entree.lat, lon: entree.lon, rayon: entree.rayon_km, carburant: entree.carburant,
        vehicules: entree.vehicules, km: entree.km_par_mois, conso: entree.conso_l_100 });
    return { station: r.station ?? null, simulation: r.simulation };
  }),
});

/** Seule action de l'assistant : elle ne s'exécute qu'après validation humaine sur l'écran « Actions à valider ». */
export const preparerAlerte = createTool({
  id: "preparer_alerte",
  description: "Prépare une alerte de prix (seuil sous lequel prévenir le gestionnaire) pour un carburant, dans un département, "
    + "en France ou à une station. L'alerte n'est créée qu'après validation humaine : dire à l'utilisateur qu'elle attend sa validation.",
  inputSchema: z.object({
    carburant: CARBURANT,
    cible: z.string().regex(/^(FR|0[1-9]|1\d|2[1-9]|[3-8]\d|9[0-5]|2A|2B|97[1-6]|\d{8})$/)
      .describe("« FR », un code de département (« 69 ») ou l'identifiant à 8 chiffres d'une station"),
    seuil: z.number().min(0.3).max(4).describe("Seuil en €/L, entre 0,30 et 4,00"),
    message: z.string().min(5).max(300).describe("Texte de l'alerte, en français"),
  }),
  outputSchema: z.object({ alerte_id: z.number(), statut: z.literal("creee") }),
  requireApproval: true,
  execute: async (entree, ctx) => trace("preparer_alerte", entree, ctx, async () => {
    const c = ctx as { agent?: { resourceId?: string } } | undefined;
    const r = await base().query(
      `INSERT INTO mastra.alerte (utilisateur, carburant, zone_code, id_pdv, seuil, message) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [c?.agent?.resourceId ?? null, entree.carburant, entree.cible.length === 8 ? null : entree.cible,
       entree.cible.length === 8 ? Number(entree.cible) : null, entree.seuil, entree.message]);
    return { alerte_id: Number(r.rows[0].id), statut: "creee" as const };
  }),
});

export const outilsLecture = { geocoderAdresse, stationsProches, stationMoinsChere, prixTempsReel, simulerEconomies, lirePrevisions, historiquePrix, etatDesDonnees };
export const tousLesOutils = { ...outilsLecture, preparerAlerte };
