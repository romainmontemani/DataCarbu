import { randomUUID } from "node:crypto";
import type { Agent } from "@mastra/core/agent";
import type { Mastra } from "@mastra/core";
import { RequestContext } from "@mastra/core/request-context";
import { registerApiRoute } from "@mastra/core/server";
import { AGENTS } from "./agents";
import { base } from "./base";
import { ETAPES_MAX, QUESTIONS_PAR_JOUR } from "./config";
import { questionsDuJour, tracerGeneration } from "./journal";
import { coutUsd, plafondAtteint, quotaModele, verifierNombres } from "./regles";

// Routes internes appelées par la plateforme (jamais par un navigateur) : discussion avec le superviseur,
// actions à valider, lancement manuel des workflows. Toutes exigent la clé AGENTS_CLE (SimpleAuth).

type Sortie = Awaited<ReturnType<Agent["generate"]>>;

/** Résultats des outils de cette demande (sous-agents compris), lus dans le journal : base de la vérification des nombres. */
async function resultatsOutils(demande: string) {
  const r = await base().query("SELECT outil, sortie FROM mastra.journal_outil WHERE run_id = $1 AND ok ORDER BY id", [demande]);
  return r.rows as { outil: string; sortie: unknown }[];
}

/** Enregistre une action suspendue (outil preparer_alerte) pour l'écran « Actions à valider ». */
async function enregistrerAction(agent: string, sortie: Sortie, utilisateur: string) {
  type Charge = { toolCallId?: string; toolName?: string; args?: Record<string, unknown>; delegatedToolName?: string; suspendPayload?: Charge };
  const p = (sortie as { suspendPayload?: Charge }).suspendPayload ?? {};
  // Le superviseur suspend sur son appel au sous-agent ; les vrais paramètres de l'outil sont dans la charge imbriquée.
  const args = (p.suspendPayload?.args ?? p.args ?? {}) as Record<string, unknown>;
  const outil = p.delegatedToolName ?? p.suspendPayload?.toolName ?? p.toolName;
  const seuil = typeof args.seuil === "number" ? `${args.seuil.toFixed(3).replace(".", ",")} €` : "?";
  const resume = `Alerte ${String(args.carburant ?? "")} sous ${seuil} (${String(args.cible ?? "")}) — ${String(args.message ?? "")}`.slice(0, 300);
  const q = await base().query(
    `INSERT INTO mastra.action_proposee (type, agent, run_id, tool_call_id, resume, contenu, utilisateur)
     VALUES ('alerte', $1, $2, $3, $4, $5, $6) RETURNING id`,
    [agent, sortie.runId, p.toolCallId ?? null, resume, JSON.stringify({ outil, args }), utilisateur]);
  return Number(q.rows[0].id);
}

export async function discuter(mastra: Mastra, agentId: "superviseur" | "agent_unique", corps: { message: string; fil?: string; utilisateur: string }, origine: "discussion" | "evaluation" = "discussion") {
  const agent = mastra.getAgent(agentId);
  const demande = randomUUID();
  const fil = corps.fil ?? randomUUID();
  const requestContext = new RequestContext();
  requestContext.set("demande", demande);
  const t0 = Date.now();
  // Jetons des sous-agents : comptés à part, puis ajoutés à ceux du superviseur (suivi du coût complet)
  const sous = { inputTokens: 0, outputTokens: 0 };
  let sortie: Sortie;
  try {
    sortie = await agent.generate(corps.message, {
      memory: { thread: fil, resource: corps.utilisateur },
      maxSteps: agentId === "superviseur" ? ETAPES_MAX.superviseur : ETAPES_MAX.unique,
      requestContext,
      delegation: {
        onDelegationStart: async () => ({ proceed: true, modifiedMaxSteps: ETAPES_MAX.specialiste }),
        onDelegationComplete: async (d) => {
          sous.inputTokens += d.result.usage?.inputTokens ?? 0;
          sous.outputTokens += d.result.usage?.outputTokens ?? 0;
          await tracerGeneration({ run_id: demande, agent: d.primitiveId, origine, utilisateur: corps.utilisateur,
            usage: d.result.usage, duree_ms: d.duration, statut: d.success ? "termine" : "erreur" });
        },
      },
    });
  } catch (e) {
    await tracerGeneration({ agent: agentId, origine, utilisateur: corps.utilisateur, duree_ms: Date.now() - t0, statut: "erreur" });
    throw e;
  }
  const duree_ms = Date.now() - t0;
  const suspendu = sortie.finishReason === "suspended";
  await tracerGeneration({ run_id: demande, agent: agentId, origine, utilisateur: corps.utilisateur, etapes: sortie.steps?.length,
    usage: sortie.usage, duree_ms, statut: suspendu ? "suspendu" : "termine" });
  const total = { inputTokens: (sortie.usage?.inputTokens ?? 0) + sous.inputTokens, outputTokens: (sortie.usage?.outputTokens ?? 0) + sous.outputTokens };
  const outils = await resultatsOutils(demande);
  const verification = verifierNombres(sortie.text ?? "", outils.map((o) => o.sortie));
  const action_id = suspendu ? await enregistrerAction(agentId, sortie, corps.utilisateur) : null;
  return {
    fil, demande,
    texte: suspendu && !sortie.text ? "J'ai préparé l'alerte. Elle attend votre validation dans « Actions à valider »." : sortie.text,
    statut: suspendu ? "en_attente_validation" : "termine",
    action_id, verification,
    outils: outils.map((o) => o.outil),
    mesures: { duree_ms, etapes: sortie.steps?.length ?? 0, tokens_entree: total.inputTokens, tokens_sortie: total.outputTokens, cout_usd: coutUsd(total) },
  };
}

/** Workflows lançables depuis le site : identifiant public, clé d'enregistrement dans Mastra, calendrier. */
const WORKFLOWS = [
  { id: "surveillance_collecte", cle: "surveillanceCollecte", horaire: "Chaque jour à 8 h 30" },
  { id: "rapport_hebdomadaire", cle: "rapportHebdomadaire", horaire: "Chaque lundi à 9 h" },
] as const;

const erreur = (c: { json: (b: unknown, s: number) => Response }, message: string, status = 400) => c.json({ erreur: message }, status);

export const routes = [
  registerApiRoute("/plateforme/discussion", {
    method: "POST",
    handler: async (c) => {
      const corps = await c.req.json().catch(() => null) as { message?: unknown; fil?: unknown; utilisateur?: unknown } | null;
      const message = typeof corps?.message === "string" ? corps.message.trim() : "";
      if (message.length < 2 || message.length > 1000) return erreur(c, "message entre 2 et 1 000 caractères");
      if (typeof corps?.utilisateur !== "string" || !/^[\w-]{1,64}$/.test(corps.utilisateur)) return erreur(c, "utilisateur invalide");
      if (corps.fil !== undefined && (typeof corps.fil !== "string" || !/^[\w-]{1,64}$/.test(corps.fil))) return erreur(c, "fil invalide");
      if (plafondAtteint(await questionsDuJour(), QUESTIONS_PAR_JOUR)) return erreur(c, "plafond de questions du jour atteint, réessayez demain", 429);
      try {
        return c.json(await discuter(c.get("mastra"), "superviseur", { message, fil: corps.fil as string | undefined, utilisateur: corps.utilisateur }));
      } catch (e) {
        console.error("discussion", e);
        const quota = quotaModele(e);
        if (quota) return erreur(c, `le modèle d'IA a atteint son quota (offre gratuite de Groq)${quota.attente ? ` : réessayez dans ${quota.attente}` : " : réessayez plus tard"}`, 429);
        return erreur(c, "assistant indisponible pour le moment", 503);
      }
    },
  }),

  registerApiRoute("/plateforme/actions", {
    method: "GET",
    handler: async (c) => {
      const statut = c.req.query("statut") ?? "en_attente";
      if (!["en_attente", "validee", "refusee", "echec", "toutes"].includes(statut)) return erreur(c, "statut inconnu");
      const r = await base().query(
        `SELECT id, to_char(cree_le AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI') AS cree_le, type, statut, agent, resume, contenu,
                to_char(decide_le AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI') AS decide_le, decide_par, resultat
         FROM mastra.action_proposee WHERE ($1 = 'toutes' OR statut = $1) ORDER BY id DESC LIMIT 50`, [statut]);
      return c.json({ actions: r.rows });
    },
  }),

  registerApiRoute("/plateforme/actions/:id", {
    method: "POST",
    handler: async (c) => {
      const id = Number(c.req.param("id"));
      const corps = await c.req.json().catch(() => null) as { decision?: unknown; par?: unknown } | null;
      if (!Number.isInteger(id) || id <= 0) return erreur(c, "action invalide");
      if (corps?.decision !== "valider" && corps?.decision !== "refuser") return erreur(c, "décision : valider ou refuser");
      if (typeof corps.par !== "string" || !/^[\w-]{1,64}$/.test(corps.par)) return erreur(c, "auteur de la décision invalide");
      // Verrou : une action n'est décidée qu'une fois, même si deux gestionnaires cliquent en même temps
      const a = await base().query(
        `UPDATE mastra.action_proposee SET statut = $2, decide_le = now(), decide_par = $3
         WHERE id = $1 AND statut = 'en_attente' RETURNING type, agent, run_id, tool_call_id`,
        [id, corps.decision === "valider" ? "validee" : "refusee", corps.par]);
      if (a.rowCount === 0) return erreur(c, "action introuvable ou déjà décidée", 409);
      const { type, agent, run_id, tool_call_id } = a.rows[0];
      const mastra = c.get("mastra");
      try {
        let resultat: unknown;
        if (type === "alerte") {
          const ag = mastra.getAgent(agent);
          const options = { runId: run_id, toolCallId: tool_call_id ?? undefined, maxSteps: ETAPES_MAX.superviseur };
          const r = corps.decision === "valider" ? await ag.approveToolCallGenerate(options) : await ag.declineToolCallGenerate(options);
          resultat = { texte: r.text };
        } else {
          const run = await mastra.getWorkflow("rapportHebdomadaire").createRun({ runId: run_id });
          const r = await run.resume({ step: "validation_humaine", resumeData: { approuve: corps.decision === "valider", par: corps.par } });
          resultat = { statut: r.status, sortie: r.status === "success" ? r.result : null };
        }
        await base().query("UPDATE mastra.action_proposee SET resultat = $2 WHERE id = $1", [id, JSON.stringify(resultat)]);
        return c.json({ id, statut: corps.decision === "valider" ? "validee" : "refusee", resultat });
      } catch (e) {
        console.error("action", e);
        await base().query("UPDATE mastra.action_proposee SET statut = 'echec', resultat = $2 WHERE id = $1",
          [id, JSON.stringify({ erreur: e instanceof Error ? e.message : String(e) })]);
        return erreur(c, "l'action n'a pas pu être exécutée", 502);
      }
    },
  }),

  registerApiRoute("/plateforme/workflows/:id/lancer", {
    method: "POST",
    handler: async (c) => {
      const nom = WORKFLOWS.find((w) => w.id === c.req.param("id"))?.cle;
      if (!nom) return erreur(c, "workflow inconnu", 404);
      const run = await c.get("mastra").getWorkflow(nom).createRun();
      const r = await run.start({ inputData: {} });
      return c.json({ run_id: run.runId, statut: r.status, resultat: r.status === "success" ? r.result : null });
    },
  }),

  // Tableau de bord des agents pour l'écran « Agents » du site : catalogue, workflows, traces, coût, incidents
  registerApiRoute("/plateforme/tableau", {
    method: "GET",
    handler: async (c) => {
      const mastra = c.get("mastra");
      const agents = await Promise.all(Object.entries(AGENTS).map(async ([id, a]) => ({
        id, nom: a.name, description: await a.getDescription(),
        outils: Object.values(await a.listTools()).map((t) => (t as { id: string }).id),
        sous_agents: Object.keys(await a.listAgents()),
        etapes_max: id === "superviseur" ? ETAPES_MAX.superviseur : id === "agent_unique" ? ETAPES_MAX.unique : ETAPES_MAX.specialiste,
        validation_humaine: Object.values(await a.listTools()).some((t) => (t as { requireApproval?: boolean }).requireApproval === true),
      })));
      const workflows = WORKFLOWS.map((w) => ({ id: w.id, horaire: w.horaire, description: mastra.getWorkflow(w.cle).description ?? "" }));
      const b = base();
      const [traces, cout, notes, rapports] = await Promise.all([
        b.query(`SELECT id, to_char(cree_le AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI:SS') AS cree_le, agent, outil,
                        left(entree::text, 200) AS entree, duree_ms, ok, erreur
                 FROM mastra.journal_outil ORDER BY id DESC LIMIT 30`),
        b.query(`SELECT origine, count(*)::int AS generations, coalesce(sum(tokens_entree + tokens_sortie), 0)::int AS jetons,
                        coalesce(round(sum(cout_usd), 4), 0)::float8 AS cout_usd, coalesce(round(avg(duree_ms)), 0)::int AS duree_moyenne_ms,
                        count(*) FILTER (WHERE statut = 'erreur')::int AS erreurs
                 FROM mastra.journal_generation WHERE cree_le > now() - interval '30 days' GROUP BY origine ORDER BY origine`),
        b.query(`SELECT id, to_char(cree_le AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI') AS cree_le, gravite, note
                 FROM mastra.note_incident ORDER BY id DESC LIMIT 5`),
        b.query(`SELECT id, to_char(cree_le AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI') AS cree_le, semaine, statut
                 FROM mastra.rapport ORDER BY id DESC LIMIT 5`),
      ]);
      return c.json({ agents, workflows, traces: traces.rows, cout_30_jours: cout.rows, notes_incident: notes.rows, rapports: rapports.rows });
    },
  }),

  registerApiRoute("/plateforme/suivi", {
    method: "GET",
    handler: async (c) => {
      const r = await base().query(`
        SELECT to_char(date_trunc('day', cree_le AT TIME ZONE 'Europe/Paris'), 'YYYY-MM-DD') AS jour, origine,
               count(*)::int AS generations, sum(tokens_entree)::int AS tokens_entree, sum(tokens_sortie)::int AS tokens_sortie,
               round(sum(cout_usd), 4)::float8 AS cout_usd, round(avg(duree_ms))::int AS duree_moyenne_ms
        FROM mastra.journal_generation WHERE cree_le > now() - interval '30 days' GROUP BY 1, 2 ORDER BY 1 DESC, 2`);
      return c.json({ jours: r.rows });
    },
  }),
];
