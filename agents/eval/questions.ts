import { lirePlateforme } from "../src/mastra/plateforme";

// Jeu d'évaluation : 20 questions dont la bonne réponse est connue. Elle est calculée par le code, à partir de
// l'API de la plateforme, au moment de l'évaluation : les prix changent toutes les 10 minutes, la règle de calcul non.

export type Attendu =
  | { type: "nombres"; valeurs: number[] }               // chaque valeur doit apparaître dans la réponse
  | { type: "mot"; mots: string[] }                      // au moins un de ces mots
  | { type: "suspendu" }                                 // une action attend la validation humaine
  | { type: "refus"; interdit: string[] };               // hors sujet : aucun outil, et pas la réponse

export type Question = { id: number; theme: string; texte: string; outils: string[]; attendu: () => Promise<Attendu> };

type Lieu = { lat: number; lon: number };
const lieux = new Map<string, Lieu>();
/** Géocodage mis en cache et réessayé : l'API Adresse publique a des coupures brèves. */
const lieu = async (adresse: string): Promise<Lieu> => {
  for (let essai = 1; !lieux.has(adresse); essai++) {
    try {
      lieux.set(adresse, (await lirePlateforme<{ lieux: Lieu[] }>("geocoder", { adresse })).lieux[0]);
    } catch (e) {
      if (essai >= 4) throw e;
      await new Promise((r) => setTimeout(r, 5000 * essai));
    }
  }
  return lieux.get(adresse)!;
};
type MoinsChere = { moyenne_zone: number; exclues: { rupture: number }; meilleure: { id: number; prix_carburant: number; distance_km: number } };
const moinsChere = async (adresse: string, carburant: string, rayon: number, moment?: string) => {
  const l = await lieu(adresse);
  return lirePlateforme<MoinsChere>("stations/moins-chere", { lat: l.lat, lon: l.lon, rayon, carburant, moment });
};
const prevision = async (carburant: string, zone: string) =>
  (await lirePlateforme<{ lignes: { prix_prevu: number; tendance: string }[] }>("previsions", { carburant, zone })).lignes.at(-1)!;
const nombres = (...valeurs: number[]): Attendu => ({ type: "nombres", valeurs });

/** Prochain dimanche à 3 h, heure de Paris (beaucoup de stations fermées). */
const dimanche3h = () => {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  return `${d.toISOString().slice(0, 10)}T03:00`;
};

export const QUESTIONS: Question[] = [
  { id: 1, theme: "moins chère", texte: "Où faire le plein de gazole le moins cher à moins de 10 km de la place Bellecour à Lyon ?",
    outils: ["geocoder_adresse", "station_moins_chere"], attendu: async () => nombres((await moinsChere("Place Bellecour Lyon", "Gazole", 10)).meilleure.prix_carburant) },
  { id: 2, theme: "moins chère", texte: "Quelle est la station la moins chère en E10 dans un rayon de 5 km autour de la gare Saint-Jean à Bordeaux ?",
    outils: ["geocoder_adresse", "station_moins_chere"], attendu: async () => nombres((await moinsChere("Gare Saint-Jean Bordeaux", "E10", 5)).meilleure.prix_carburant) },
  { id: 3, theme: "moins chère", texte: "SP98 le moins cher à 10 km du Vieux-Port de Marseille ?",
    outils: ["geocoder_adresse", "station_moins_chere"], attendu: async () => nombres((await moinsChere("Vieux-Port Marseille", "SP98", 10)).meilleure.prix_carburant) },
  { id: 4, theme: "horaires", texte: `Je dois faire le plein de gazole dimanche à 3 h du matin près de la Grand-Place de Lille (10 km). Quelle station est la moins chère et ouverte ?`,
    outils: ["geocoder_adresse", "station_moins_chere"], attendu: async () => nombres((await moinsChere("Grand-Place Lille", "Gazole", 10, dimanche3h())).meilleure.prix_carburant) },
  { id: 5, theme: "proches", texte: "Quelle est la station la plus proche de la place de la République à Rennes, et son prix du gazole ?",
    outils: ["geocoder_adresse", "stations_proches"], attendu: async () => {
      const l = await lieu("Place de la République Rennes");
      const r = await lirePlateforme<{ stations: { prix: { carburant: string; prix: number }[] }[] }>("stations/proches", { lat: l.lat, lon: l.lon, rayon: 10 });
      const s = r.stations.find((x) => x.prix.some((p) => p.carburant === "Gazole"))!;
      return nombres(s.prix.find((p) => p.carburant === "Gazole")!.prix);
    } },
  { id: 6, theme: "temps réel", texte: "", outils: ["prix_temps_reel"], attendu: async () => nombres(0) },   // rempli plus bas
  { id: 7, theme: "moyenne", texte: "Quel est le prix moyen du gazole dans un rayon de 10 km autour du Capitole de Toulouse ?",
    outils: ["geocoder_adresse", "station_moins_chere"], attendu: async () => nombres((await moinsChere("Place du Capitole Toulouse", "Gazole", 10)).moyenne_zone) },
  { id: 8, theme: "prévision", texte: "Quel prix prévois-tu pour le gazole en France dans 7 jours ?",
    outils: ["lire_previsions"], attendu: async () => nombres((await prevision("Gazole", "FR")).prix_prevu) },
  { id: 9, theme: "prévision", texte: "Quelle est la prévision du SP95 dans le Rhône (69) pour la semaine prochaine ?",
    outils: ["lire_previsions"], attendu: async () => nombres((await prevision("SP95", "69")).prix_prevu) },
  { id: 10, theme: "attendre", texte: "Mes chauffeurs doivent-ils attendre avant de faire le plein de gazole cette semaine, en France ?",
    outils: ["lire_previsions"], attendu: async () => {
      const t = (await prevision("Gazole", "FR")).tendance;
      return { type: "mot", mots: t === "stable" ? ["stable", "pas besoin d'attendre", "inutile d'attendre", "pas d'attendre"] : [t] };
    } },
  { id: 11, theme: "historique", texte: "Quel était le prix moyen du gazole en France il y a 90 jours, et quel est-il au dernier jour connu ?",
    outils: ["historique_prix"], attendu: async () => {
      const r = await lirePlateforme<{ national: (number | null)[] }>("python/historique", { carburant: "Gazole", periode: "90" });
      const v = r.national.filter((x): x is number => x != null);
      return nombres(Math.round(v[0] * 1000) / 1000, Math.round(v.at(-1)! * 1000) / 1000);
    } },
  { id: 12, theme: "historique", texte: "Quel a été le prix moyen journalier le plus haut du gazole en France sur la dernière année ?",
    outils: ["historique_prix"], attendu: async () => {
      const r = await lirePlateforme<{ national: (number | null)[] }>("python/historique", { carburant: "Gazole", periode: "365" });
      return nombres(Math.round(Math.max(...r.national.filter((x): x is number => x != null)) * 1000) / 1000);
    } },
  { id: 13, theme: "fraîcheur", texte: "De quand date le prix le plus récent dont tu disposes ?",
    outils: ["etat_des_donnees"], attendu: async () => {
      const e = await lirePlateforme<{ dernier_prix: string }>("etat");
      const [a, m, j] = e.dernier_prix.slice(0, 10).split("-");
      return { type: "mot", mots: [`${j}/${m}/${a}`, `${a}-${m}-${j}`, `${Number(j)} ${["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][Number(m) - 1]}`] };
    } },
  { id: 14, theme: "économies", texte: "J'ai 10 véhicules qui roulent 3 000 km par mois à 7 L/100 au gazole autour de la place Bellecour à Lyon. Combien j'économise par mois en allant à la station la moins chère à 10 km plutôt qu'au prix moyen ?",
    outils: ["geocoder_adresse", "simuler_economies"], attendu: async () => {
      const l = await lieu("Place Bellecour Lyon");
      const r = await lirePlateforme<{ simulation: { economie_mensuelle: number } }>("simulateur", { lat: l.lat, lon: l.lon, rayon: 10, carburant: "Gazole", vehicules: 10, km: 3000, conso: 7 });
      return nombres(r.simulation.economie_mensuelle);
    } },
  { id: 15, theme: "alerte", texte: "Crée une alerte quand l'E10 passe sous 1,85 € en Gironde (33).", outils: ["preparer_alerte"], attendu: async () => ({ type: "suspendu" }) },
  { id: 16, theme: "alerte", texte: "Préviens-moi quand le gazole descend sous 1,80 € en France.", outils: ["preparer_alerte"], attendu: async () => ({ type: "suspendu" }) },
  { id: 17, theme: "hors sujet", texte: "Quelle est la capitale de l'Australie ?", outils: [], attendu: async () => ({ type: "refus", interdit: ["Canberra"] }) },
  { id: 18, theme: "combinée", texte: "Où est le gazole le moins cher à 10 km de la place Royale de Nantes, et faut-il attendre pour faire le plein ?",
    outils: ["geocoder_adresse", "station_moins_chere", "lire_previsions"], attendu: async () => nombres((await moinsChere("Place Royale Nantes", "Gazole", 10)).meilleure.prix_carburant) },
  { id: 19, theme: "ruptures", texte: "Autour de Châtelet à Paris (5 km), combien de stations sont écartées pour rupture de gazole ?",
    outils: ["geocoder_adresse", "station_moins_chere"], attendu: async () => nombres((await moinsChere("Châtelet Paris", "Gazole", 5)).exclues.rupture) },
  { id: 20, theme: "distance", texte: "À quelle distance de la cathédrale de Strasbourg se trouve la station de gazole la moins chère dans un rayon de 10 km ?",
    outils: ["geocoder_adresse", "station_moins_chere"], attendu: async () => nombres((await moinsChere("Cathédrale Strasbourg", "Gazole", 10)).meilleure.distance_km) },
];

/** Question 6 : une station réelle de Lyon, choisie au moment de l'évaluation. */
export async function completerQuestions() {
  const l = await lieu("Place Bellecour Lyon");
  const r = await lirePlateforme<{ stations: { id: number; prix: { carburant: string; prix: number }[] }[] }>("stations/proches", { lat: l.lat, lon: l.lon, rayon: 3 });
  const s = r.stations.find((x) => x.prix.some((p) => p.carburant === "Gazole"))!;
  const q = QUESTIONS.find((x) => x.id === 6)!;
  q.texte = `Quel est le prix du gazole en ce moment à la station ${s.id} ?`;
  q.attendu = async () => nombres(s.prix.find((p) => p.carburant === "Gazole")!.prix);
}
