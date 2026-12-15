"use client";
import { useJson } from "./useJson";

type Etat = {
  dernier_prix: string | null;
  temps_reel: { fin: string; statut: string } | null;
  passages_ok_1h: number;
};

const heure = (s: string) => new Date(s).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Bandeau de fraîcheur : le flux temps réel est-il bien chargé dans la base ? */
export default function EtatPipeline() {
  const { donnees: e, erreur } = useJson<Etat>("/api/v1/etat", 60_000);
  if (erreur) return <p className="etat"><span className="pastille hs" aria-hidden />Base injoignable</p>;
  if (!e) return null;
  const tr = e.temps_reel;
  const retardMin = tr ? (Date.now() - new Date(tr.fin).getTime()) / 60_000 : Infinity;
  const ok = tr?.statut === "OK" && retardMin < 25;   // 2 passages manqués tolérés
  return (
    <p className="etat" aria-live="polite" title={`${e.passages_ok_1h} chargements réussis dans la dernière heure`}>
      <span className={`pastille${ok ? "" : " hs"}`} aria-hidden />
      {tr
        ? <>Pipeline temps réel : base chargée à {heure(tr.fin)}{e.dernier_prix && <> · dernier prix {heure(e.dernier_prix)}</>}{!ok && " · en retard"}</>
        : "Pipeline temps réel pas encore lancé"}
    </p>
  );
}
