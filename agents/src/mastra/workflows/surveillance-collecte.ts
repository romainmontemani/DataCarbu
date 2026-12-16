import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { base } from "../base";
import { ETAPES_MAX } from "../config";
import { tracerGeneration } from "../journal";
import { lirePlateforme } from "../plateforme";
import { anomaliesCollecte, type EtatCollecte } from "../regles";

// Workflow 1 — surveillance quotidienne de la collecte (8 h 30, heure de Paris) :
// contrôle de l'état du pipeline par le code ; si anomalie, l'analyste rédige une note d'incident, enregistrée.
// Aucune action extérieure : la note est lue sur la plateforme.

const ANOMALIE = z.object({ code: z.string(), gravite: z.enum(["attention", "critique"]), detail: z.string() });
const CONTROLE = z.object({ etat: z.any(), anomalies: z.array(ANOMALIE) });
const SORTIE = z.object({ anomalies: z.number(), note_id: z.number().nullable(), note: z.string().nullable() });

const controler = createStep({
  id: "controler",
  description: "Lit l'état du pipeline et détecte les anomalies (règles du code, sans IA)",
  inputSchema: z.object({}),
  outputSchema: CONTROLE,
  execute: async () => {
    const etat = await lirePlateforme<EtatCollecte>("etat");
    return { etat, anomalies: anomaliesCollecte(etat, new Date()) };
  },
});

const toutVaBien = createStep({
  id: "tout_va_bien",
  inputSchema: CONTROLE,
  outputSchema: SORTIE,
  execute: async () => ({ anomalies: 0, note_id: null, note: null }),
});

const redigerNote = createStep({
  id: "rediger_note",
  description: "Fait rédiger une note d'incident par l'agent analyste, puis l'enregistre",
  inputSchema: CONTROLE,
  outputSchema: SORTIE,
  execute: async ({ inputData, mastra, runId }) => {
    const t0 = Date.now();
    const analyste = mastra.getAgent("analyste");
    const r = await analyste.generate(
      `Rédige une note d'incident de 5 lignes au plus pour l'équipe technique : ce qui ne va pas, l'impact pour les gestionnaires
(prix affichés moins frais), et la première vérification à faire (journal etl/logs/temps_reel.log, service pipeline dans Coolify).
N'invente aucun chiffre : utilise seulement ces constats.
État : ${JSON.stringify(inputData.etat)}
Anomalies : ${JSON.stringify(inputData.anomalies)}`,
      { maxSteps: ETAPES_MAX.specialiste },
    );
    await tracerGeneration({ run_id: runId, agent: "analyste", origine: "workflow", etapes: r.steps?.length, usage: r.usage, duree_ms: Date.now() - t0, statut: "termine" });
    const gravite = inputData.anomalies.some((a) => a.gravite === "critique") ? "critique" : "attention";
    const q = await base().query("INSERT INTO mastra.note_incident (gravite, anomalies, note) VALUES ($1, $2, $3) RETURNING id",
      [gravite, JSON.stringify(inputData.anomalies), r.text]);
    return { anomalies: inputData.anomalies.length, note_id: Number(q.rows[0].id), note: r.text };
  },
});

export const surveillanceCollecte = createWorkflow({
  id: "surveillance_collecte",
  description: "Surveillance quotidienne de la collecte des prix ; note d'incident rédigée par un agent en cas d'anomalie.",
  inputSchema: z.object({}),
  outputSchema: SORTIE,
  schedule: { cron: "30 8 * * *", timezone: "Europe/Paris", inputData: {} },
})
  .then(controler)
  .branch([
    [async ({ inputData }) => inputData.anomalies.length === 0, toutVaBien],
    [async ({ inputData }) => inputData.anomalies.length > 0, redigerNote],
  ])
  .commit();
