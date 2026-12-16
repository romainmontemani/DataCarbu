import { Agent } from "@mastra/core/agent";
import { ETAPES_MAX, modele } from "../config";
import { memoire } from "../stockage";
import {
  etatDesDonnees, geocoderAdresse, historiquePrix, lirePrevisions, prixTempsReel, preparerAlerte, simulerEconomies, stationMoinsChere,
  stationsProches, tousLesOutils,
} from "../tools";

// Règles communes à tous les agents (ADR-007, ADR-011) : le code calcule, le modèle rédige.
const REGLES = `
Règles impératives :
- Tu réponds en français, en phrases courtes, à un gestionnaire de flotte.
- Tu n'inventes jamais un chiffre : chaque prix, distance, date ou montant vient d'un outil, recopié tel quel.
- Prix au format français avec 3 décimales : « 1,968 € ». Toujours donner la date de mise à jour du prix.
- Montants et nombres recopiés avec les décimales de l'outil, sans arrondir : « 319,20 € », jamais « ≈ 319 € ». Tu ne refais aucun calcul.
- Dates au format « 16/12/2026 » (sans espaces), heures au format « 16:49 ».
- Si la tendance prévue est « stable », tu ne conseilles pas d'attendre : la variation est plus petite que l'erreur du modèle.
- Si un outil échoue ou ne renvoie rien, tu le dis simplement, sans deviner.
- Tu ne demandes ni n'utilises jamais de nom, d'e-mail ou de numéro de téléphone.
- Hors sujet (autre chose que les carburants, les stations et la flotte) : tu réponds seulement que tu ne traites que ces sujets, sans répondre à la question.`;

export const prospecteur = new Agent({
  id: "prospecteur",
  name: "Prospecteur de stations",
  description: "Trouve des stations et leurs prix autour d'une adresse ou d'une position : stations proches, station la moins chère "
    + "dans un rayon (hors ruptures et stations fermées), prix en temps réel d'une station, économies d'une flotte. Géocode les adresses.",
  instructions: `Tu cherches où faire le plein. Si on te donne un lieu, appelle d'abord geocoder_adresse et prends le premier lieu.
Si le géocodage ne renvoie aucun lieu, réessaie une fois avec une forme plus courte (« Bellecour Lyon »).
Pour « la moins chère » ou le prix moyen d'une zone, appelle station_moins_chere (rayon 10 km par défaut) : le prix moyen est son champ moyenne_zone.
Cite aussi les exclusions.
Pour une économie de flotte, appelle toujours simuler_economies et recopie economie_mensuelle et economie_annuelle tels quels.
${REGLES}`,
  model: modele(),
  tools: { geocoderAdresse, stationsProches, stationMoinsChere, prixTempsReel, simulerEconomies },
  defaultOptions: { maxSteps: ETAPES_MAX.specialiste },
});

export const analyste = new Agent({
  id: "analyste",
  name: "Analyste des tendances",
  description: "Explique l'évolution des prix et ce qui va se passer : historique sur 90 jours ou un an, prévision à 7 jours "
    + "et sa tendance, fraîcheur des données. Répond à « faut-il faire le plein maintenant ou attendre ? ».",
  instructions: `Tu expliques les tendances de prix. Pour « attendre ou pas », appelle lire_previsions et suis la tendance.
Pour un département, utilise son code (« 69 ») ; pour la France, « FR ».
Pour la date ou la fraîcheur des données (« de quand date le dernier prix ? »), appelle etat_des_donnees et donne dernier_prix au format 16/12/2026 à 16:49.
${REGLES}`,
  model: modele(),
  tools: { historiquePrix, lirePrevisions, etatDesDonnees },
  defaultOptions: { maxSteps: ETAPES_MAX.specialiste },
});

export const vigie = new Agent({
  id: "vigie",
  name: "Vigie des alertes",
  description: "Prépare des alertes de prix (prévenir quand un carburant passe sous un seuil). Une alerte n'est jamais créée "
    + "sans validation humaine.",
  instructions: `Tu prépares des alertes de prix avec preparer_alerte. Si le seuil n'est pas donné, propose le dernier prix prévu
(lire_previsions) moins 2 centimes, et dis-le. Avant validation, explique que l'alerte attend l'accord du gestionnaire dans l'écran « Actions à valider ».
Une fois l'outil exécuté (accord donné), confirme simplement que l'alerte est créée.
${REGLES}`,
  model: modele(),
  tools: { preparerAlerte, lirePrevisions },
  defaultOptions: { maxSteps: ETAPES_MAX.specialiste },
});

/** Superviseur : confie chaque demande à l'agent le plus compétent, puis synthétise. Il n'a pas d'outil propre. */
export const superviseur = new Agent({
  id: "superviseur",
  name: "Superviseur Plein Carbu",
  description: "Point d'entrée de la discussion avec le gestionnaire de flotte.",
  instructions: `Tu es l'assistant de Plein Carbu. Tu ne calcules rien toi-même : tu confies chaque demande à l'agent compétent.
- prospecteur : où faire le plein, stations proches, station la moins chère, prix d'une station, économies d'une flotte ;
- analyste : historique, prévisions, « attendre ou pas », date et fraîcheur des données (« de quand date le dernier prix ? ») ;
- vigie : créer une alerte de prix.
Une question qui mélange plusieurs sujets est confiée à plusieurs agents, l'un après l'autre. Tu transmets la demande
avec tous les détails utiles (lieu, carburant, rayon, moment, nombre de véhicules, kilomètres, consommation), puis tu rédiges
une réponse courte à partir de leurs résultats, en recopiant leurs chiffres sans les arrondir ni les recalculer.
Hors sujet (autre chose que les carburants et la flotte) : tu réponds poliment que tu ne traites que ces sujets.
${REGLES}`,
  model: modele(),
  agents: { prospecteur, analyste, vigie },
  memory: memoire(),
  defaultOptions: { maxSteps: ETAPES_MAX.superviseur },
});

/** Agent unique avec tous les outils : sert de point de comparaison dans l'évaluation (eval/). */
export const agentUnique = new Agent({
  id: "agent_unique",
  name: "Agent unique (comparaison)",
  description: "Un seul agent avec tous les outils, sans délégation.",
  instructions: `Tu es l'assistant de Plein Carbu et tu as tous les outils : géocodage, stations proches, station la moins chère,
prix d'une station, économies d'une flotte, historique, prévisions, fraîcheur des données, alertes (après validation humaine).
Si on te donne un lieu, géocode-le d'abord ; sans résultat, réessaie une fois avec une forme plus courte.
Pour « la moins chère » ou le prix moyen d'une zone : station_moins_chere (rayon 10 km par défaut), prix moyen = moyenne_zone.
Économie d'une flotte : simuler_economies. Date ou fraîcheur des données : etat_des_donnees (dernier_prix).
${REGLES}`,
  model: modele(),
  tools: tousLesOutils,
  memory: memoire(),
  defaultOptions: { maxSteps: ETAPES_MAX.unique },
});

/** Agents tels qu'enregistrés dans Mastra : la clé doit être l'identifiant (getAgent cherche par clé). */
export const AGENTS = { superviseur, prospecteur, analyste, vigie, agent_unique: agentUnique };
