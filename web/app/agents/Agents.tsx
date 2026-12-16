"use client";
import Link from "next/link";
import { useState } from "react";
import EnTete from "@/components/EnTete";
import { useJson } from "@/components/useJson";
import { dateHeure } from "@/lib/affichage";

type Tableau = {
  agents: { id: string; nom: string; description: string; outils: string[]; sous_agents: string[]; etapes_max: number; validation_humaine: boolean }[];
  workflows: { id: string; horaire: string; description: string }[];
  traces: { id: string; cree_le: string; agent: string | null; outil: string; entree: string | null; duree_ms: number; ok: boolean; erreur: string | null }[];
  cout_30_jours: { origine: string; generations: number; jetons: number; cout_usd: number; duree_moyenne_ms: number; erreurs: number }[];
  notes_incident: { id: string; cree_le: string; gravite: string; note: string }[];
  rapports: { id: string; cree_le: string; semaine: string; statut: string }[];
};

const ORIGINE: Record<string, string> = { discussion: "Questions des clients", workflow: "Workflows planifiés", evaluation: "Évaluation (20 questions)" };
const NOM_WF: Record<string, string> = { surveillance_collecte: "Surveillance de la collecte", rapport_hebdomadaire: "Rapport client hebdomadaire" };
const nombre = (x: number) => x.toLocaleString("fr-FR");
const dollars = (x: number) => `${x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} $`;
const secondes = (ms: number) => `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;

export default function Agents() {
  const [version, setVersion] = useState(0);
  const { donnees: d, erreur } = useJson<Tableau>(`/api/v1/agents?v=${version}`, 60_000);
  const [lance, setLance] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const lancer = async (id: string) => {
    setLance(id); setMsg(null);
    const r = await fetch(`/api/v1/agents/workflows/${id}`, { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setLance(null);
    if (!r?.ok) setMsg(j.erreur ?? "Lancement impossible.");
    else if (j.statut === "suspended") setMsg(`${NOM_WF[id]} : rapport prêt, il attend votre validation dans « Actions à valider ».`);
    else setMsg(`${NOM_WF[id]} : terminé (${j.statut === "success" ? "succès" : j.statut}).`);
    setVersion((v) => v + 1);
  };

  const total = d?.cout_30_jours.reduce((a, x) => ({ g: a.g + x.generations, j: a.j + x.jetons, c: a.c + x.cout_usd, e: a.e + x.erreurs }), { g: 0, j: 0, c: 0, e: 0 });

  return (
    <>
      <EnTete sousTitre="Ce que font les agents, ce qu’ils coûtent, ce qu’ils ont appelé" />
      <main>
        {erreur && <p className="alerte">{erreur}</p>}
        {!d && !erreur && <p className="note">Chargement…</p>}
        {d && total && (
          <>
            <section aria-labelledby="t-usage">
              <h2 id="t-usage">Usage sur 30 jours</h2>
              <div className="tuiles">
                <div className="tuile"><span className="tuile-nom">Réponses générées</span><span className="tuile-prix">{nombre(total.g)}</span></div>
                <div className="tuile"><span className="tuile-nom">Jetons consommés</span><span className="tuile-prix">{nombre(total.j)}</span></div>
                <div className="tuile"><span className="tuile-nom">Coût estimé</span><span className="tuile-prix">{dollars(total.c)}</span><span className="tuile-sous">au tarif payant de Groq</span></div>
                <div className="tuile"><span className="tuile-nom">Erreurs</span><span className="tuile-prix">{nombre(total.e)}</span></div>
              </div>
              <table>
                <thead><tr><th>Origine</th><th className="num">Réponses</th><th className="num">Jetons</th><th className="num">Coût</th><th className="num">Durée moyenne</th><th className="num">Erreurs</th></tr></thead>
                <tbody>{d.cout_30_jours.map((x) => (
                  <tr key={x.origine}><td>{ORIGINE[x.origine] ?? x.origine}</td><td className="num">{nombre(x.generations)}</td><td className="num">{nombre(x.jetons)}</td>
                    <td className="num">{dollars(x.cout_usd)}</td><td className="num">{secondes(x.duree_moyenne_ms)}</td><td className="num">{nombre(x.erreurs)}</td></tr>
                ))}</tbody>
              </table>
            </section>

            <section aria-labelledby="t-equipe">
              <h2 id="t-equipe">Équipe d’agents</h2>
              <p className="note">Le superviseur reçoit chaque question et la confie au bon spécialiste. Aucun agent n’écrit dans les données carburant ; seule la vigie prépare des alertes, créées uniquement après votre validation.</p>
              <table>
                <thead><tr><th>Agent</th><th>Rôle</th><th>Outils</th><th className="num">Étapes max</th></tr></thead>
                <tbody>{d.agents.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.nom}</strong>{a.id === "agent_unique" && <span className="etiquette">témoin d’évaluation</span>}</td>
                    <td>{a.description}</td>
                    <td>{a.sous_agents.length > 0 ? `Délègue à : ${a.sous_agents.join(", ")}` : a.outils.map((o) => <code key={o} className="outil">{o}</code>)}
                      {a.validation_humaine && <div className="note"><b aria-hidden>!</b> Écriture soumise à validation humaine</div>}</td>
                    <td className="num">{a.etapes_max}</td>
                  </tr>
                ))}</tbody>
              </table>
            </section>

            <section aria-labelledby="t-wf">
              <h2 id="t-wf">Workflows</h2>
              {msg && <p className="alerte" role="status">{msg}{msg.includes("Actions à valider") && <> <Link href="/actions">Ouvrir →</Link></>}</p>}
              <div className="colonnes">
                {d.workflows.map((w) => (
                  <div key={w.id} className="bloc">
                    <h3>{NOM_WF[w.id] ?? w.id}</h3>
                    <p className="note">{w.horaire}</p>
                    <p>{w.description}</p>
                    <button className="secondaire" disabled={lance !== null} onClick={() => lancer(w.id)}>
                      {lance === w.id ? "En cours… (jusqu’à 1 min)" : "Lancer maintenant"}</button>
                    {w.id === "surveillance_collecte" && (
                      <p className="note">{d.notes_incident.length === 0 ? "Aucune note d’incident."
                        : `Dernière note : ${dateHeure(d.notes_incident[0].cree_le)} (${d.notes_incident[0].gravite}) — ${d.notes_incident[0].note.slice(0, 160)}…`}</p>
                    )}
                    {w.id === "rapport_hebdomadaire" && (
                      <p className="note">{d.rapports.length === 0 ? "Aucun rapport." : `Dernier rapport : ${dateHeure(d.rapports[0].cree_le)}, ${d.rapports[0].statut === "envoye" ? "envoyé" : d.rapports[0].statut}.`}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section aria-labelledby="t-traces">
              <h2 id="t-traces">Derniers appels d’outils</h2>
              <table>
                <thead><tr><th>Heure</th><th>Agent</th><th>Outil</th><th>Paramètres</th><th className="num">Durée</th><th>Résultat</th></tr></thead>
                <tbody>{d.traces.map((t) => (
                  <tr key={t.id}>
                    <td>{dateHeure(t.cree_le)}</td><td>{t.agent ?? "—"}</td><td><code className="outil">{t.outil}</code></td>
                    <td><code className="param">{t.entree ?? ""}</code></td><td className="num">{nombre(t.duree_ms)} ms</td>
                    <td className="etat-mot">{t.ok ? <><b aria-hidden>●</b>Réussi</> : <><b aria-hidden>○</b>Échec{t.erreur ? ` : ${t.erreur.slice(0, 80)}` : ""}</>}</td>
                  </tr>
                ))}</tbody>
              </table>
              <p className="note">Chaque appel est conservé dans le journal (entrée, sortie, durée), pour l’audit.</p>
            </section>
          </>
        )}
      </main>
    </>
  );
}
