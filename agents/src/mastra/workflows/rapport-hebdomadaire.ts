import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { base } from "../base";
import { ETAPES_MAX } from "../config";
import { tracerGeneration } from "../journal";
import { lirePlateforme } from "../plateforme";
import { anomaliesRegion, type IndicateurRegion, tauxNationaux, verifierNombres } from "../regles";

// Workflow 2 — rapport hebdomadaire client (lundi 9 h, heure de Paris) :
// 1. indicateurs extraits en SQL (API de la plateforme) ; 2. anomalies détectées en parallèle, une région par branche ;
// 3. commentaire rédigé par l'agent analyste, nombres vérifiés ; 4. PAUSE : validation humaine sur l'écran
// « Actions à valider » ; 5. envoi (publication du rapport aux clients sur la plateforme) seulement après accord.

const INDICATEUR = z.object({
  region: z.string(), nom: z.string(), carburant: z.string(), stations: z.number(), prix_moyen: z.number(),
  ecart_national: z.number(), part_prix_anciens: z.number(), part_ruptures: z.number(),
  ruptures_nationales: z.number().optional(), prix_anciens_nationaux: z.number().optional(),
});
const NATIONAL = z.array(z.object({ carburant: z.string(), prix_moyen: z.number(), stations: z.number() }));
const ANOMALIE_REGION = z.object({ region: z.string(), nom: z.string(), anomalies: z.array(z.string()) });

const extraireIndicateurs = createStep({
  id: "extraire_indicateurs",
  inputSchema: z.object({}),
  outputSchema: z.object({ reference: z.string(), national: NATIONAL, regions: z.array(z.array(INDICATEUR)) }),
  execute: async () => {
    const r = await lirePlateforme<{ reference: string; national: z.infer<typeof NATIONAL>; regions: IndicateurRegion[] }>("indicateurs");
    const parRegion = new Map<string, IndicateurRegion[]>();
    for (const l of tauxNationaux(r.regions)) parRegion.set(l.region, [...(parRegion.get(l.region) ?? []), l]);
    return { reference: r.reference, national: r.national, regions: [...parRegion.values()] };
  },
});

const regionsSeules = createStep({
  id: "regions",
  inputSchema: z.object({ reference: z.string(), national: NATIONAL, regions: z.array(z.array(INDICATEUR)) }),
  outputSchema: z.array(z.array(INDICATEUR)),
  execute: async ({ inputData }) => inputData.regions,
});

const detecterAnomalies = createStep({
  id: "detecter_anomalies",
  description: "Anomalies d'une région (exécuté en parallèle pour toutes les régions)",
  inputSchema: z.array(INDICATEUR),
  outputSchema: ANOMALIE_REGION,
  execute: async ({ inputData }) => anomaliesRegion(inputData),
});

const BROUILLON = z.object({
  reference: z.string(), national: NATIONAL, anomalies: z.array(ANOMALIE_REGION), commentaire: z.string(),
  verification: z.object({ ok: z.boolean(), introuvables: z.array(z.number()) }),
});

const rediger = createStep({
  id: "rediger_commentaire",
  inputSchema: z.array(ANOMALIE_REGION),
  outputSchema: BROUILLON,
  execute: async ({ inputData, getStepResult, mastra, runId }) => {
    const ind = getStepResult(extraireIndicateurs) as { reference: string; national: z.infer<typeof NATIONAL> };
    const signalees = inputData.filter((r) => r.anomalies.length > 0);
    const t0 = Date.now();
    const r = await mastra.getAgent("analyste").generate(
      `Rédige le commentaire du rapport hebdomadaire pour des gestionnaires de flotte (8 lignes au plus) :
la situation nationale des prix, les régions à surveiller et un conseil pratique. Appelle lire_previsions pour le Gazole en France
si tu veux parler de la semaine qui vient. Recopie les chiffres tels quels, sans en calculer de nouveaux.
Données du ${ind.reference} — moyennes nationales : ${JSON.stringify(ind.national)}
Régions avec anomalies : ${JSON.stringify(signalees)}`,
      { maxSteps: ETAPES_MAX.specialiste },
    );
    await tracerGeneration({ run_id: runId, agent: "analyste", origine: "workflow", etapes: r.steps?.length, usage: r.usage, duree_ms: Date.now() - t0, statut: "termine" });
    const resultats = [ind.national, signalees, ...(r.toolResults ?? []).map((t) => (t as { payload?: { result?: unknown } }).payload?.result)];
    return { reference: ind.reference, national: ind.national, anomalies: signalees, commentaire: r.text, verification: verifierNombres(r.text, resultats) };
  },
});

const validationHumaine = createStep({
  id: "validation_humaine",
  description: "Pause jusqu'à la décision d'un gestionnaire sur l'écran « Actions à valider »",
  inputSchema: BROUILLON,
  outputSchema: BROUILLON.extend({ approuve: z.boolean(), par: z.string() }),
  resumeSchema: z.object({ approuve: z.boolean(), par: z.string() }),
  suspendSchema: z.object({ action_id: z.number() }),
  execute: async ({ inputData, resumeData, suspend, runId }) => {
    if (!resumeData) {
      const q = await base().query(
        `INSERT INTO mastra.action_proposee (type, agent, run_id, resume, contenu) VALUES ('rapport_hebdomadaire', 'rapport_hebdomadaire', $1, $2, $3) RETURNING id`,
        [runId, `Rapport hebdomadaire du ${inputData.reference.slice(0, 10).split("-").reverse().join("/")} : ${inputData.anomalies.filter((a) => a.anomalies.length > 0).length} région(s) signalée(s) sur ${inputData.anomalies.length}`, JSON.stringify(inputData)]);
      return suspend({ action_id: Number(q.rows[0].id) });
    }
    return { ...inputData, ...resumeData };
  },
});

const envoyer = createStep({
  id: "envoyer",
  description: "Publie le rapport aux clients s'il est approuvé ; sinon l'archive comme refusé",
  inputSchema: BROUILLON.extend({ approuve: z.boolean(), par: z.string() }),
  outputSchema: z.object({ rapport_id: z.number(), statut: z.enum(["envoye", "refuse"]) }),
  execute: async ({ inputData }) => {
    const statut = inputData.approuve ? "envoye" : "refuse";
    const q = await base().query(
      `INSERT INTO mastra.rapport (semaine, indicateurs, anomalies, commentaire, statut, envoye_le)
       VALUES (date_trunc('week', $1::timestamp)::date, $2, $3, $4, $5, CASE WHEN $5 = 'envoye' THEN now() END) RETURNING id`,
      [inputData.reference, JSON.stringify(inputData.national), JSON.stringify(inputData.anomalies), inputData.commentaire, statut]);
    return { rapport_id: Number(q.rows[0].id), statut: statut as "envoye" | "refuse" };
  },
});

export const rapportHebdomadaire = createWorkflow({
  id: "rapport_hebdomadaire",
  description: "Rapport hebdomadaire client : indicateurs SQL, anomalies par région en parallèle, commentaire d'un agent, validation humaine, envoi.",
  inputSchema: z.object({}),
  outputSchema: z.object({ rapport_id: z.number(), statut: z.enum(["envoye", "refuse"]) }),
  schedule: { cron: "0 9 * * 1", timezone: "Europe/Paris", inputData: {} },
})
  .then(extraireIndicateurs)
  .then(regionsSeules)
  .foreach(detecterAnomalies, { concurrency: 13 })
  .then(rediger)
  .then(validationHumaine)
  .then(envoyer)
  .commit();
