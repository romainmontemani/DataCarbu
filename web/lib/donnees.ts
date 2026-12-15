import "server-only";
import { pool } from "./db";
import { CARBURANTS, PRIX_MAX, PRIX_MIN, VALIDITE_JOURS, moyenne, quintiles, type Carburant } from "./prix";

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
