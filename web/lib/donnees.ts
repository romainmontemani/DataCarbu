import "server-only";
import { pool } from "./db";
import { CARBURANTS, PRIX_MAX, PRIX_MIN, VALIDITE_JOURS, moyenne, quintiles, type Carburant } from "./prix";
import { distanceKm, ouverture, type Ouverture } from "./geo";

export type PrixStation = {
  id: number; carburant: Carburant; prix: number; maj: string;
  lat: number | null; lon: number | null;
  adresse: string; ville: string; cp: string; dep: string | null; autoroute: boolean;
};

// Dernier prix valide de chaque station et de chaque carburant :
// moins de 14 jours avant le dernier prix chargé, entre 0,3 et 4 €, station non fermée définitivement.
const SQL_PRIX = `
WITH ref AS (SELECT max(date_maj) AS m FROM prix_carburant),
d AS (
  SELECT DISTINCT ON (p.id_pdv, p.carburant_id) p.id_pdv, p.carburant_id, p.prix, p.date_maj
  FROM prix_carburant p, ref
  WHERE p.date_maj > ref.m - make_interval(days => $1)
  ORDER BY p.id_pdv, p.carburant_id, p.date_maj DESC)
SELECT d.id_pdv::text AS id, c.carburant, d.prix::float8 AS prix,
       to_char(d.date_maj, 'YYYY-MM-DD"T"HH24:MI') AS maj,
       s.latitude::float8 AS lat, s.longitude::float8 AS lon,
       coalesce(s.adresse, '') AS adresse,
       coalesce(co.ville, s.ville_source, '') AS ville,
       coalesce(co.cp, s.cp_source, '') AS cp,
       co.id_departement AS dep, s.pop = 'A' AS autoroute,
       (SELECT to_char(m, 'YYYY-MM-DD"T"HH24:MI') FROM ref) AS reference
FROM d
JOIN carburant c USING (carburant_id)
JOIN station s USING (id_pdv)
LEFT JOIN commune co USING (id_commune)
WHERE d.prix BETWEEN $2 AND $3
  AND NOT EXISTS (
    SELECT 1 FROM fermeture f, ref
    WHERE f.id_pdv = d.id_pdv AND f.fermeture_type = 'D'
      AND f.fermeture_debut <= ref.m AND (f.fermeture_fin IS NULL OR f.fermeture_fin > ref.m))`;

type Instantane = { reference: string; lignes: PrixStation[]; calcule_a: number };
const DUREE_CACHE_MS = 60_000;          // le pipeline temps réel charge la base toutes les 10 minutes
const g = globalThis as unknown as { __prix?: Promise<Instantane>; __deps?: Promise<Departement[]>; __etat?: { t: number; v: Promise<EtatPipeline> } };

/** Instantané des prix valides, gardé 10 minutes en mémoire (requête d'environ 1 s). */
export async function instantane(): Promise<Instantane> {
  const enCours = g.__prix;
  if (enCours) {
    const v = await enCours.catch(() => null);
    if (v && Date.now() - v.calcule_a < DUREE_CACHE_MS) return v;
    if (g.__prix !== enCours) return g.__prix!;     // un autre appel a déjà relancé le calcul
  }
  g.__prix = (async () => {
    const r = await pool().query(SQL_PRIX, [VALIDITE_JOURS, PRIX_MIN, PRIX_MAX]);
    const lignes: PrixStation[] = r.rows.map((x) => ({
      id: Number(x.id), carburant: x.carburant, prix: x.prix, maj: x.maj, lat: x.lat, lon: x.lon,
      adresse: x.adresse, ville: x.ville, cp: (x.cp ?? "").trim(), dep: x.dep, autoroute: !!x.autoroute,
    }));
    return { reference: r.rows[0]?.reference ?? "", lignes, calcule_a: Date.now() };
  })();
  g.__prix.catch(() => { g.__prix = undefined; });   // un échec n'est pas mis en cache
  return g.__prix;
}

export type Departement = { code: string; nom: string };

export async function departements(): Promise<Departement[]> {
  g.__deps ??= pool()
    .query("SELECT id_departement AS code, nom_departement AS nom FROM departement ORDER BY id_departement")
    .then((r) => r.rows as Departement[]);
  g.__deps.catch(() => { g.__deps = undefined; });
  return g.__deps;
}

export async function resumePrix(carburant: Carburant, dep: string | null) {
  const { reference, lignes } = await instantane();
  const national = CARBURANTS.map((c) => {
    const p = lignes.filter((l) => l.carburant === c).map((l) => l.prix);
    return { carburant: c, prix: moyenne(p), stations: p.length };
  });
  let departement = null;
  if (dep) {
    const nom = (await departements()).find((d) => d.code === dep)?.nom ?? dep;
    const ici = lignes.filter((l) => l.dep === dep && l.carburant === carburant).sort((a, b) => a.prix - b.prix);
    departement = {
      code: dep, nom, prix: moyenne(ici.map((l) => l.prix)), stations: ici.length,
      moins_cheres: ici.slice(0, 10).map(({ id, adresse, ville, cp, prix, maj, autoroute }) =>
        ({ id, adresse, ville, cp, prix, maj, autoroute })),
    };
  }
  return { reference, carburant, national, departement };
}

/** Données compactes pour la carte : [lat, lon, prix, id, ville, adresse, maj]. */
export async function stationsCarte(carburant: Carburant) {
  const { reference, lignes } = await instantane();
  const ici = lignes.filter((l) => l.carburant === carburant && l.lat != null && l.lon != null);
  return {
    reference, carburant,
    seuils: quintiles(ici.map((l) => l.prix)),
    stations: ici.map((l) => [l.lat, l.lon, l.prix, l.id, `${l.cp} ${l.ville}`.trim(), l.adresse, l.maj, l.dep]),
  };
}

export type EtatPipeline = {
  dernier_prix: string | null;          // prix le plus récent en base
  temps_reel: { fin: string; statut: string } | null;   // dernier passage du flux temps réel
  quotidien: { fin: string; statut: string } | null;    // dernier chargement du fichier annuel
  passages_ok_1h: number;
};

/** État du pipeline, lu dans chargement_log (gardé 30 s). */
export async function etatPipeline(): Promise<EtatPipeline> {
  if (g.__etat && Date.now() - g.__etat.t < 30_000) return g.__etat.v;
  const v = pool().query(`
    SELECT (SELECT to_char(max(date_maj), 'YYYY-MM-DD"T"HH24:MI') FROM prix_carburant) AS dernier_prix,
      (SELECT json_build_object('fin', to_char(coalesce(fin, debut) AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI:SS'), 'statut', statut)
         FROM chargement_log WHERE fichier LIKE 'instantane%' ORDER BY id_chargement DESC LIMIT 1) AS temps_reel,
      (SELECT json_build_object('fin', to_char(coalesce(fin, debut) AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI:SS'), 'statut', statut)
         FROM chargement_log WHERE fichier NOT LIKE 'instantane%' ORDER BY id_chargement DESC LIMIT 1) AS quotidien,
      (SELECT count(*)::int FROM chargement_log
         WHERE fichier LIKE 'instantane%' AND statut = 'OK' AND debut > now() - interval '1 hour') AS passages_ok_1h`)
    .then((r) => r.rows[0] as EtatPipeline);
  v.catch(() => { g.__etat = undefined; });
  g.__etat = { t: Date.now(), v };
  return v;
}

// ---------- Proximité, ruptures, horaires (carte autour d'une position, station la moins chère) ----------

type InfosStations = {
  calcule_a: number;
  horaires: Map<number, { horaires: string | null; automate: boolean }>;
  ruptures: Set<string>;                   // « id_pdv|carburant » en rupture en ce moment
  fermees: Set<number>;                    // fermeture temporaire en cours (INV-4)
};
const gi = globalThis as unknown as { __infos?: Promise<InfosStations> };

/** Horaires, ruptures et fermetures temporaires en cours, gardés 10 minutes (rythme du flux officiel). */
async function infosStations(): Promise<InfosStations> {
  const enCours = gi.__infos;
  if (enCours) {
    const v = await enCours.catch(() => null);
    if (v && Date.now() - v.calcule_a < 600_000) return v;
  }
  gi.__infos = (async () => {
    const [h, r, f] = await Promise.all([
      pool().query("SELECT id_pdv::text AS id, horaires, automate_24_24::text = '1' AS automate FROM station"),
      pool().query(`SELECT r.id_pdv::text AS id, c.carburant FROM rupture r JOIN carburant c USING (carburant_id)
                    WHERE r.rupture_debut <= now() AND (r.rupture_fin IS NULL OR r.rupture_fin > now())`),
      pool().query(`SELECT DISTINCT id_pdv::text AS id FROM fermeture
                    WHERE fermeture_type = 'T' AND fermeture_debut <= now() AND (fermeture_fin IS NULL OR fermeture_fin > now())`),
    ]);
    return {
      calcule_a: Date.now(),
      horaires: new Map(h.rows.map((x) => [Number(x.id), { horaires: x.horaires, automate: !!x.automate }])),
      ruptures: new Set(r.rows.map((x) => `${x.id}|${x.carburant}`)),
      fermees: new Set(f.rows.map((x) => Number(x.id))),
    };
  })();
  gi.__infos.catch(() => { gi.__infos = undefined; });
  return gi.__infos;
}

export type StationProche = {
  id: number; adresse: string; ville: string; cp: string; dep: string | null; autoroute: boolean;
  lat: number; lon: number; distance_km: number;
  prix: { carburant: Carburant; prix: number; maj: string; rupture: boolean }[];
  ouverture: Ouverture; fermeture_temporaire: boolean;
};

/** Stations dans un rayon, avec le dernier prix valide de chaque carburant et sa date. */
export async function stationsProches(lat: number, lon: number, rayonKm: number, quand = new Date(), limite = 200) {
  const [{ reference, lignes }, infos] = await Promise.all([instantane(), infosStations()]);
  const parStation = new Map<number, StationProche>();
  for (const l of lignes) {
    if (l.lat == null || l.lon == null) continue;
    const d = distanceKm(lat, lon, l.lat, l.lon);
    if (d > rayonKm) continue;
    let s = parStation.get(l.id);
    if (!s) {
      const h = infos.horaires.get(l.id);
      s = {
        id: l.id, adresse: l.adresse, ville: l.ville, cp: l.cp, dep: l.dep, autoroute: l.autoroute,
        lat: l.lat, lon: l.lon, distance_km: Math.round(d * 100) / 100, prix: [],
        ouverture: ouverture(h?.horaires ?? null, h?.automate ?? false, quand),
        fermeture_temporaire: infos.fermees.has(l.id),
      };
      parStation.set(l.id, s);
    }
    s.prix.push({ carburant: l.carburant, prix: l.prix, maj: l.maj, rupture: infos.ruptures.has(`${l.id}|${l.carburant}`) });
  }
  const stations = [...parStation.values()].sort((a, b) => a.distance_km - b.distance_km).slice(0, limite);
  for (const s of stations) s.prix.sort((a, b) => CARBURANTS.indexOf(a.carburant) - CARBURANTS.indexOf(b.carburant));
  return { reference, centre: { lat, lon }, rayon_km: rayonKm, stations };
}

/**
 * Station la moins chère pour un carburant dans un rayon, à un instant donné :
 * exclut les ruptures du carburant, les fermetures temporaires et les stations fermées à cette heure.
 * Les stations aux horaires inconnus sont gardées, et signalées.
 */
export async function moinsChere(lat: number, lon: number, rayonKm: number, carburant: Carburant, quand = new Date()) {
  const { reference, stations } = await stationsProches(lat, lon, rayonKm, quand, 10_000);
  const exclues = { rupture: 0, fermeture_temporaire: 0, fermee_a_cette_heure: 0 };
  const candidates = [];
  for (const s of stations) {
    const p = s.prix.find((x) => x.carburant === carburant);
    if (!p) continue;
    if (p.rupture) { exclues.rupture++; continue; }
    if (s.fermeture_temporaire) { exclues.fermeture_temporaire++; continue; }
    if (s.ouverture === "fermee") { exclues.fermee_a_cette_heure++; continue; }
    candidates.push({ ...s, prix_carburant: p.prix, maj: p.maj });
  }
  candidates.sort((a, b) => a.prix_carburant - b.prix_carburant || a.distance_km - b.distance_km);
  const prixZone = moyenne(candidates.map((c) => c.prix_carburant));
  return {
    reference, carburant, rayon_km: rayonKm, moment: quand.toISOString(),
    moyenne_zone: prixZone == null ? null : Math.round(prixZone * 1000) / 1000,
    stations_comparees: candidates.length, exclues,
    meilleure: candidates[0] ?? null,
    suivantes: candidates.slice(1, 5),
  };
}

/** Derniers prix valides d'une station (le flux temps réel charge la base toutes les 10 minutes). */
export async function prixStation(id: number) {
  const [{ reference, lignes }, infos] = await Promise.all([instantane(), infosStations()]);
  const ici = lignes.filter((l) => l.id === id);
  if (ici.length === 0) return null;
  const s = ici[0];
  const h = infos.horaires.get(id);
  return {
    reference, id, adresse: s.adresse, ville: s.ville, cp: s.cp, dep: s.dep, lat: s.lat, lon: s.lon,
    horaires: h?.horaires ?? null, automate_24_24: h?.automate ?? false,
    ouverture_maintenant: ouverture(h?.horaires ?? null, h?.automate ?? false, new Date()),
    fermeture_temporaire: infos.fermees.has(id),
    prix: ici.map((l) => ({ carburant: l.carburant, prix: l.prix, maj: l.maj, rupture: infos.ruptures.has(`${id}|${l.carburant}`) })),
  };
}

/**
 * Prévisions à 7 jours du modèle retenu pour une zone (département ou « FR »).
 * « stable » (INV-5) quand la variation prévue est inférieure à l'erreur du modèle.
 */
export async function previsions(carburant: Carburant, zone: string) {
  const r = await pool().query(`
    WITH dernier AS (SELECT max(date_calcul) AS d FROM prevision_prix)
    SELECT to_char(p.date_cible, 'YYYY-MM-DD') AS date_cible, p.horizon_jours, p.prix_prevu::float8 AS prix_prevu,
           p.prix_dernier::float8 AS prix_dernier, to_char(p.date_donnees, 'YYYY-MM-DD') AS date_donnees,
           p.modele, p.mae_validation::float8 AS mae_centimes, to_char(p.date_calcul, 'YYYY-MM-DD"T"HH24:MI') AS calcule_le
    FROM prevision_prix p JOIN carburant c USING (carburant_id), dernier
    WHERE p.date_calcul = dernier.d AND c.carburant = $1 AND p.zone_code = $2 AND p.retenu
    ORDER BY p.horizon_jours`, [carburant, zone]);
  return {
    carburant, zone,
    lignes: r.rows.map((x) => {
      const variation = x.prix_dernier == null ? null : Math.round((x.prix_prevu - x.prix_dernier) * 1000) / 1000;
      const stable = variation == null || Math.abs(variation) * 100 < x.mae_centimes;
      return { ...x, variation, tendance: stable ? "stable" : variation! > 0 ? "hausse" : "baisse" };
    }),
  };
}

// ---------- Indicateurs par région (rapport hebdomadaire) ----------

const gr = globalThis as unknown as { __regions?: Promise<Map<string, { code: string; nom: string }>> };

/** Région de chaque département (table departement → region). */
function regionsParDepartement() {
  gr.__regions ??= pool().query(
    `SELECT d.id_departement AS dep, r.id_region::text AS code, r.nom_region AS nom
     FROM departement d JOIN region r USING (id_region)`)
    .then((r) => new Map(r.rows.map((x) => [x.dep as string, { code: x.code as string, nom: x.nom as string }])));
  gr.__regions.catch(() => { gr.__regions = undefined; });
  return gr.__regions;
}

export type IndicateurRegion = {
  region: string; nom: string; carburant: Carburant; stations: number; prix_moyen: number;
  ecart_national: number; part_prix_anciens: number; part_ruptures: number;
};

/**
 * Indicateurs par région et carburant : prix moyen, écart à la moyenne nationale,
 * part des prix de plus de 7 jours, part des stations en rupture.
 */
export async function indicateursRegions() {
  const [{ reference, lignes }, infos, regions] = await Promise.all([instantane(), infosStations(), regionsParDepartement()]);
  const ref = new Date(reference).getTime();
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const national = new Map(CARBURANTS.map((c) => [c, moyenne(lignes.filter((l) => l.carburant === c).map((l) => l.prix)) ?? 0]));
  const groupes = new Map<string, { region: { code: string; nom: string }; carburant: Carburant; prix: number[]; anciens: number; ruptures: number }>();
  for (const l of lignes) {
    const region = l.dep ? regions.get(l.dep) : undefined;
    if (!region) continue;
    const k = `${region.code}|${l.carburant}`;
    let g = groupes.get(k);
    if (!g) groupes.set(k, (g = { region, carburant: l.carburant, prix: [], anciens: 0, ruptures: 0 }));
    g.prix.push(l.prix);
    if (ref - new Date(l.maj).getTime() > 7 * 86_400_000) g.anciens++;
    if (infos.ruptures.has(`${l.id}|${l.carburant}`)) g.ruptures++;
  }
  const lignesRegions: IndicateurRegion[] = [...groupes.values()].map((g) => {
    const m = moyenne(g.prix)!;
    return {
      region: g.region.code, nom: g.region.nom, carburant: g.carburant, stations: g.prix.length, prix_moyen: r3(m),
      ecart_national: r3(m - national.get(g.carburant)!), part_prix_anciens: r3(g.anciens / g.prix.length),
      part_ruptures: r3(g.ruptures / g.prix.length),
    };
  }).sort((a, b) => a.region.localeCompare(b.region) || CARBURANTS.indexOf(a.carburant) - CARBURANTS.indexOf(b.carburant));
  return {
    reference,
    national: CARBURANTS.map((c) => ({ carburant: c, prix_moyen: r3(national.get(c)!), stations: lignes.filter((l) => l.carburant === c).length })),
    regions: lignesRegions,
  };
}
