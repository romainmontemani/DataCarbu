// Règles pures de proximité, d'horaires et d'économies : testées par Vitest (tests/geo.test.ts).

/** Distance à vol d'oiseau en km (formule de haversine). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

export const RAYON_MAX_KM = 50;

export function estPosition(lat: number, lon: number): boolean {
  // France métropolitaine et outre-mer : bornes larges, rejette seulement l'absurde
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -22 && lat <= 52 && lon >= -64 && lon <= 56;
}

const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export type Ouverture = "ouverte" | "fermee" | "inconnu";

/**
 * Ouverture à un instant donné, d'après le texte officiel des horaires
 * (« Lundi 07.00-19.30 ; … ; Dimanche fermé », plages multiples « 07.00-12.00/14.00-19.00 »).
 * Un automate 24/24 est toujours ouvert. Un jour sans horaire renseigné donne « inconnu » :
 * la station n'est pas exclue, mais l'incertitude est affichée.
 */
export function ouverture(horaires: string | null, automate24: boolean, quand: Date): Ouverture {
  if (automate24) return "ouverte";
  if (!horaires) return "inconnu";
  const jour = JOURS[quand.getDay()];
  const morceau = horaires.split(";").map((s) => s.trim()).find((s) => s.startsWith(jour));
  if (!morceau) return "inconnu";
  const reste = morceau.slice(jour.length).trim();
  if (reste === "") return "inconnu";
  if (/ferm/i.test(reste)) return "fermee";
  const minutes = quand.getHours() * 60 + quand.getMinutes();
  const plages = [...reste.matchAll(/(\d{2})\.(\d{2})-(\d{2})\.(\d{2})/g)];
  if (plages.length === 0) return "inconnu";
  for (const p of plages) {
    const debut = +p[1] * 60 + +p[2];
    let fin = +p[3] * 60 + +p[4];
    if (fin <= debut) fin += 24 * 60;              // « 00.00-00.00 » ou plage qui passe minuit
    if (minutes >= debut && minutes < fin) return "ouverte";
  }
  return "fermee";
}

export type Simulation = {
  litres_par_mois: number;
  prix_reference: number;
  prix_choisi: number;
  economie_par_litre: number;
  economie_mensuelle: number;
  economie_annuelle: number;
};

/**
 * Économies d'une flotte : N véhicules × consommation (L/100 km) × distance mensuelle,
 * payés au prix choisi plutôt qu'au prix de référence (moyenne de la zone, par défaut).
 * Les montants sont arrondis au centime ; une économie négative signale un surcoût.
 */
export function simulerEconomies(p: {
  vehicules: number; km_par_mois: number; conso_l_100: number; prix_reference: number; prix_choisi: number;
}): Simulation {
  const litres = (p.vehicules * p.km_par_mois * p.conso_l_100) / 100;
  const parLitre = p.prix_reference - p.prix_choisi;
  const cent = (x: number) => Math.round(x * 100) / 100;
  return {
    litres_par_mois: Math.round(litres),
    prix_reference: p.prix_reference,
    prix_choisi: p.prix_choisi,
    economie_par_litre: Math.round(parLitre * 1000) / 1000,
    economie_mensuelle: cent(litres * parLitre),
    economie_annuelle: cent(litres * parLitre * 12),
  };
}
