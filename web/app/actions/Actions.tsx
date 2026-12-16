"use client";
import { useState } from "react";
import EnTete from "@/components/EnTete";
import { useJson } from "@/components/useJson";
import { dateHeure } from "@/lib/affichage";

type Action = { id: number; type: "alerte" | "rapport_hebdomadaire"; statut: string; agent: string | null; resume: string; cree_le: string; decide_le: string | null };

const TYPE = { alerte: "Alerte de prix", rapport_hebdomadaire: "Rapport hebdomadaire" } as const;
const STATUT: Record<string, string> = { en_attente: "En attente", validee: "Validée", refusee: "Refusée", echec: "Échec" };

export default function Actions() {
  const [vue, setVue] = useState<"en_attente" | "toutes">("en_attente");
  const [version, setVersion] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [occupe, setOccupe] = useState<number | null>(null);
  const { donnees, erreur } = useJson<{ actions: Action[] }>(`/api/v1/actions?statut=${vue}&v=${version}`, 30_000);

  const decider = async (id: number, decision: "valider" | "refuser") => {
    setOccupe(id); setMsg(null);
    const r = await fetch(`/api/v1/actions/${id}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setOccupe(null);
    setMsg(r?.ok ? (decision === "valider" ? "Action validée et exécutée." : "Action refusée : rien n’a été fait.") : (j.erreur ?? "Décision non enregistrée."));
    setVersion((v) => v + 1);
  };

  return (
    <>
      <EnTete sousTitre="Rien n’est envoyé ni enregistré sans votre accord" />
      <main>
        <section aria-labelledby="t-act">
          <div className="titre-ligne">
            <h2 id="t-act">Actions proposées par les agents</h2>
            <div className="segments" role="group" aria-label="Filtre">
              <button aria-pressed={vue === "en_attente"} onClick={() => setVue("en_attente")}>À valider</button>
              <button aria-pressed={vue === "toutes"} onClick={() => setVue("toutes")}>Historique</button>
            </div>
          </div>
          {msg && <p className="alerte" role="status">{msg}</p>}
          {erreur && <p className="alerte">{erreur}</p>}
          {donnees && donnees.actions.length === 0 && <p className="note">Aucune action {vue === "en_attente" ? "en attente" : "pour l’instant"}.</p>}
          {donnees?.actions.map((a) => (
            <div key={a.id} className="bloc">
              <div className="titre-ligne">
                <h3>{TYPE[a.type] ?? a.type}<span className="etiquette">{STATUT[a.statut] ?? a.statut}</span></h3>
                <span className="note">Proposée le {dateHeure(a.cree_le)}{a.agent ? ` par l’agent ${a.agent}` : ""}</span>
              </div>
              <p>{a.resume}</p>
              {a.statut === "en_attente" ? (
                <div className="actions-boutons">
                  <button className="principal" disabled={occupe === a.id} onClick={() => decider(a.id, "valider")}>Valider</button>
                  <button className="secondaire" disabled={occupe === a.id} onClick={() => decider(a.id, "refuser")}>Refuser</button>
                </div>
              ) : a.decide_le && <p className="note">Décidée le {dateHeure(a.decide_le)}</p>}
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
