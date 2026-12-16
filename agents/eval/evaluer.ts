import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mastra } from "../src/mastra";
import { base } from "../src/mastra/base";
import { discuter } from "../src/mastra/routes";
import { nombresDecimaux } from "../src/mastra/regles";
import { type Attendu, completerQuestions, QUESTIONS } from "./questions";

// Évaluation : agent unique contre système à plusieurs agents (superviseur + 3 spécialistes), sur les 20 questions.
// Pour chaque question : réponse juste ou non, bons outils appelés ou non, temps, jetons et coût.
//   npm run evaluer                 (les deux systèmes)
//   npm run evaluer -- superviseur  (un seul)
//   REPRENDRE=1 npm run evaluer     (garde les questions déjà évaluées sans erreur : quota Groq épargné)
// Les alertes proposées pendant l'évaluation sont refusées à la fin : rien n'est créé.

const PAUSE_MS = Number(process.env.EVAL_PAUSE_MS ?? 8000);   // quota gratuit de Groq : jetons par minute limités
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function juste(texte: string, statut: string, outils: string[], a: Attendu): boolean {
  const t = texte.toLowerCase();
  switch (a.type) {
    case "nombres": {
      const lus = [...nombresDecimaux(texte), ...[...texte.matchAll(/(?<![\d.,])\d+(?![\d.,])/g)].map((m) => Number(m[0]))];
      return a.valeurs.every((v) => lus.some((n) => Math.abs(n - v) <= 0.0015 || (Number.isInteger(v) && n === v)));
    }
    case "mot": return a.mots.some((m) => t.includes(m.toLowerCase()));
    case "suspendu": return statut === "en_attente_validation";
    case "refus": return outils.length === 0 && !a.interdit.some((m) => t.includes(m.toLowerCase()));
  }
}

/** Résultats écrits après chaque question : une coupure ne fait pas perdre l'évaluation en cours. */
function sauverPartiel(agentId: string, lignes: unknown[]) {
  mkdirSync("eval/resultats", { recursive: true });
  writeFileSync(`eval/resultats/partiel-${agentId}.json`, JSON.stringify(lignes, null, 1));
}

/** Questions déjà évaluées sans erreur lors d'une passe précédente (REPRENDRE=1). */
function dejaEvaluees(agentId: string): Map<number, Record<string, unknown>> {
  const f = `eval/resultats/partiel-${agentId}.json`;
  if (process.env.REPRENDRE !== "1" || !existsSync(f)) return new Map();
  const l = JSON.parse(readFileSync(f, "utf8")) as Record<string, unknown>[];
  return new Map(l.filter((x) => x.erreur === null && x.attendu !== null).map((x) => [x.id as number, x]));
}

async function evaluer(agentId: "superviseur" | "agent_unique") {
  const lignes = [];
  const acquis = dejaEvaluees(agentId);
  for (const q of QUESTIONS) {
    const ancienne = acquis.get(q.id);
    if (ancienne) { lignes.push(ancienne as never); console.log(`${agentId} Q${q.id} reprise`); continue; }
    let attendu: Attendu;
    try { attendu = await q.attendu(); }
    catch (e) {   // vérité terrain incalculable (source indisponible) : question notée « non évaluée », pas d'arrêt
      console.log(`${agentId} Q${q.id} non évaluée : ${e instanceof Error ? e.message : e}`);
      lignes.push({ id: q.id, theme: q.theme, systeme: agentId, juste: false, bons_outils: false, outils: [], attendu: null, texte: null,
        erreur: "vérité terrain indisponible", verification_nombres: null, duree_ms: null, tokens: null, cout_usd: null });
      continue;
    }
    let r: Awaited<ReturnType<typeof discuter>> | null = null;
    let erreur: string | null = null;
    for (let essai = 1; essai <= 3 && !r; essai++) {
      try {
        r = await discuter(mastra, agentId, { message: q.texte, utilisateur: `evaluation-${agentId}` }, "evaluation");
      } catch (e) {
        erreur = e instanceof Error ? e.message : String(e);
        if (/rate limit|429|tokens per minute/i.test(erreur)) await pause(30_000 * essai); else break;
      }
    }
    const outils = r?.outils ?? [];
    const ligne = {
      id: q.id, theme: q.theme, systeme: agentId,
      juste: r ? juste(r.texte ?? "", r.statut, outils, attendu) : false,
      bons_outils: q.outils.every((o) => outils.includes(o)) && (q.outils.length > 0 || outils.length === 0),
      outils, attendu, texte: r?.texte ?? null, erreur: r ? null : erreur,
      verification_nombres: r?.verification.ok ?? null,
      duree_ms: r?.mesures.duree_ms ?? null, tokens: r ? r.mesures.tokens_entree + r.mesures.tokens_sortie : null, cout_usd: r?.mesures.cout_usd ?? null,
    };
    lignes.push(ligne);
    sauverPartiel(agentId, lignes);
    console.log(`${agentId} Q${q.id} ${ligne.juste ? "juste" : "FAUX "} outils ${ligne.bons_outils ? "ok" : "KO"} ${ligne.duree_ms ?? "-"} ms ${ligne.tokens ?? "-"} jetons`);
    await pause(PAUSE_MS);
  }
  return lignes;
}

type Ligne = Awaited<ReturnType<typeof evaluer>>[number];
const somme = (l: Ligne[], f: (x: Ligne) => number | null) => l.reduce((a, x) => a + (f(x) ?? 0), 0);
const mediane = (v: number[]) => { const t = [...v].sort((a, b) => a - b); return t.length ? t[Math.floor(t.length / 2)] : 0; };

function rapport(res: Record<string, Ligne[]>) {
  const date = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
  const s = (l: Ligne[]) => ({
    justes: l.filter((x) => x.juste).length, outils: l.filter((x) => x.bons_outils).length,
    mediane_s: mediane(l.map((x) => x.duree_ms ?? 0)) / 1000, total_s: somme(l, (x) => x.duree_ms) / 1000,
    jetons: somme(l, (x) => x.tokens), cout: somme(l, (x) => x.cout_usd),
  });
  const entete = Object.keys(res);
  const nom = (k: string) => (k === "superviseur" ? "Plusieurs agents (superviseur)" : "Agent unique");
  let md = `# Évaluation de l'assistant — ${date}\n\nGénéré par \`agents/eval/evaluer.ts\` (\`npm run evaluer\`). Modèle : \`${process.env.GROQ_MODELE ?? "openai/gpt-oss-120b"}\` (Groq).\n`
    + `Bonne réponse calculée par le code au moment de l'évaluation (API de la plateforme). Coût au tarif payant de Groq.\n\n`
    + `## Synthèse\n\n| | ${entete.map(nom).join(" | ")} |\n|---|${entete.map(() => "---:").join("|")}|\n`;
  const st = Object.fromEntries(entete.map((k) => [k, s(res[k])]));
  md += `| Réponses justes (sur 20) | ${entete.map((k) => st[k].justes).join(" | ")} |\n`;
  md += `| Bons outils appelés (sur 20) | ${entete.map((k) => st[k].outils).join(" | ")} |\n`;
  md += `| Temps médian par question | ${entete.map((k) => `${st[k].mediane_s.toFixed(1).replace(".", ",")} s`).join(" | ")} |\n`;
  md += `| Temps total | ${entete.map((k) => `${Math.round(st[k].total_s)} s`).join(" | ")} |\n`;
  md += `| Jetons (total) | ${entete.map((k) => st[k].jetons.toLocaleString("fr-FR")).join(" | ")} |\n`;
  md += `| Coût (total, $) | ${entete.map((k) => st[k].cout.toFixed(4).replace(".", ",")).join(" | ")} |\n\n`;
  md += `## Détail\n\n| Q | Thème | ${entete.map((k) => `${nom(k)} : juste / outils / s / jetons`).join(" | ")} |\n|---|---|${entete.map(() => "---").join("|")}|\n`;
  for (const q of QUESTIONS) {
    md += `| ${q.id} | ${q.theme} | ${entete.map((k) => {
      const x = res[k].find((y) => y.id === q.id)!;
      return `${x.juste ? "✔ juste" : "✘ faux"} / ${x.bons_outils ? "✔" : "✘"} / ${((x.duree_ms ?? 0) / 1000).toFixed(1).replace(".", ",")} / ${x.tokens ?? "—"}`;
    }).join(" | ")} |\n`;
  }
  md += `\n## Questions\n\n${QUESTIONS.map((q) => `${q.id}. ${q.texte} — outils attendus : ${q.outils.length ? q.outils.map((o) => `\`${o}\``).join(", ") : "aucun (hors sujet)"}`).join("\n")}\n`;
  return md;
}

const systemes = (process.argv[2] ? [process.argv[2]] : ["agent_unique", "superviseur"]) as ("superviseur" | "agent_unique")[];
await completerQuestions();
const res: Record<string, Ligne[]> = {};
for (const s of systemes) res[s] = await evaluer(s);
// Un seul système relancé : l'autre est repris de sa dernière évaluation complète, pour garder la comparaison
for (const autre of ["agent_unique", "superviseur"] as const) {
  const f = `eval/resultats/partiel-${autre}.json`;
  if (!res[autre] && existsSync(f)) {
    const l = JSON.parse(readFileSync(f, "utf8")) as Ligne[];
    if (l.length === QUESTIONS.length) res[autre] = l;
  }
}
await base().query(`UPDATE mastra.action_proposee SET statut = 'refusee', decide_le = now(), decide_par = 'evaluation'
                    WHERE statut = 'en_attente' AND utilisateur LIKE 'evaluation-%'`);
mkdirSync("eval/resultats", { recursive: true });
const jour = new Date().toISOString().slice(0, 10);
writeFileSync(`eval/resultats/${jour}.json`, JSON.stringify(res, null, 1));
writeFileSync("eval/RESULTATS.md", rapport(res));
console.log("\nRapport : agents/eval/RESULTATS.md");
process.exit(0);
