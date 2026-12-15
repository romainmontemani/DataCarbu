"use client";
import { useState } from "react";
import {
  Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ReferenceArea,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CARBURANTS, euros, type Carburant } from "@/lib/prix";
import { useJson } from "./useJson";

// Les données viennent du service Python (etl/app_flotte) via /api/v1/python/… :
// prix en direct de l'API officielle (rafraîchie par l'État toutes les 10 min), historique et prévisions de la base.
type Direct = {
  disponible: boolean; erreur: string | null; recupere_a: string; derniere_maj: string;
  national: Record<string, { prix: number | null; stations: number }>;
  ruptures: Record<string, number>;
};
type Historique = { pas: "jour" | "semaine"; dates: string[]; national: (number | null)[]; departement?: (number | null)[]; crise: [string, string] | null };
type Previsions = { zone: string; lignes: { carburant: string; date_donnees: string; date_cible: string; prix_dernier: number; prix_prevu: number; erreur_cts: number | null; reference: boolean }[] };

const ENCRE = "#141414", ORANGE = "#B8410A", GRIS = "#5A534B", GRILLE = "#E4DDD2";
const heure = (d: Date | string | null) => d ? new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";
const jourCourt = (s: string) => new Date(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
const axePrix = (v: number) => v.toFixed(2).replace(".", ",");

function Etat({ recuA, erreur, chargement, periode }: { recuA: Date | null; erreur: string | null; chargement: boolean; periode: string }) {
  return (
    <p className="etat" aria-live="polite">
      <span className={`pastille${erreur ? " hs" : ""}`} aria-hidden />
      {erreur ? erreur : chargement && !recuA ? "Connexion au service Python…" : `Reçu à ${heure(recuA)} · actualisé ${periode}`}
    </p>
  );
}

export default function GraphiquesPython({ carburant, dep }: { carburant: Carburant; dep: string | null }) {
  const [periode, setPeriode] = useState<"90" | "365" | "tout">("90");
  const qDep = dep ? `&dep=${dep}` : "";
  const direct = useJson<Direct>(`/api/v1/python/direct?carburant=${carburant}${qDep}`, 60_000);
  const hist = useJson<Historique>(`/api/v1/python/historique?carburant=${carburant}&periode=${periode}${qDep}`, 5 * 60_000);
  const prev = useJson<Previsions>(`/api/v1/python/previsions?${dep ? `dep=${dep}` : ""}`, 5 * 60_000);

  const barres = direct.donnees?.disponible
    ? CARBURANTS.filter((c) => direct.donnees!.national[c]?.prix != null)
        .map((c) => ({ carburant: c, prix: direct.donnees!.national[c].prix, stations: direct.donnees!.national[c].stations, rupture: direct.donnees!.ruptures[c] ?? 0 }))
    : [];
  const courbe = hist.donnees ? hist.donnees.dates.map((d, i) => ({
    date: d, national: hist.donnees!.national[i], departement: hist.donnees!.departement?.[i] ?? null,
  })) : [];
  const valeurs = courbe.flatMap((p) => [p.national, p.departement]).filter((v): v is number => v != null);
  const domaine: [number, number] = valeurs.length ? [Math.floor(Math.min(...valeurs) * 20) / 20, Math.ceil(Math.max(...valeurs) * 20) / 20] : [0, 3];
  const crise = hist.donnees?.crise;

  return (
    <div className="graphes">
      <article className="bloc">
        <h3>Prix moyen en direct, France entière (€/L)</h3>
        <Etat {...direct} periode="chaque minute" />
        {direct.donnees?.disponible && (
          <p className="note">Flux instantané officiel lu par le service Python · dernier prix déclaré à {heure(direct.donnees.derniere_maj)}</p>
        )}
        <div className="graphe" role="img" aria-label="Prix moyen en direct par carburant">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={barres} margin={{ top: 28, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke={GRILLE} />
              <XAxis dataKey="carburant" tick={{ fill: ENCRE, fontSize: 13 }} axisLine={{ stroke: GRIS }} tickLine={false} />
              <YAxis domain={[0, 2.5]} ticks={[0, 0.5, 1, 1.5, 2, 2.5]} tickFormatter={axePrix} tick={{ fill: GRIS, fontSize: 12 }} axisLine={false} tickLine={false} width={44} unit="" />
              <Tooltip formatter={(v) => [euros(Number(v)), "Prix moyen"]}
                labelFormatter={(l, p) => `${l} · ${p?.[0]?.payload?.stations?.toLocaleString("fr-FR") ?? ""} stations`} cursor={{ fill: "#F1EBE1" }} />
              <Bar dataKey="prix" fill={ORANGE} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                <LabelList dataKey="prix" position="top" formatter={(v) => Number(v).toFixed(3).replace(".", ",")} fill={ENCRE} fontSize={12} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {barres.length > 0 && (
          <p className="note">Stations en rupture temporaire : {barres.map((b) => `${b.carburant} ${b.rupture}`).join(" · ")}</p>
        )}
      </article>

      <article className="bloc">
        <div className="titre-ligne">
          <h3>Évolution du prix · {carburant}</h3>
          <div className="segments" role="group" aria-label="Période">
            {([["90", "3 mois"], ["365", "1 an"], ["tout", "Tout"]] as const).map(([v, t]) => (
              <button key={v} aria-pressed={periode === v} onClick={() => setPeriode(v)}>{t}</button>
            ))}
          </div>
        </div>
        <Etat {...hist} periode="toutes les 5 minutes" />
        <div className="graphe" role="img" aria-label={`Évolution du prix du ${carburant}`}>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={courbe} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={GRILLE} />
              {crise && <ReferenceArea x1={crise[0]} x2={crise[1]} fill="#EFE9DF" fillOpacity={0.7} ifOverflow="hidden"
                label={{ value: "crise 2026", position: "insideTopLeft", fill: GRIS, fontSize: 11 }} />}
              <XAxis dataKey="date" tickFormatter={jourCourt} minTickGap={40} tick={{ fill: GRIS, fontSize: 12 }} axisLine={{ stroke: GRIS }} tickLine={false} />
              <YAxis domain={domaine} tickFormatter={axePrix} tick={{ fill: GRIS, fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
              <Tooltip formatter={(v, n) => [euros(Number(v)), n]} labelFormatter={(l) => new Date(String(l)).toLocaleDateString("fr-FR", { dateStyle: "long" })} />
              <Legend verticalAlign="top" align="right" iconType="plainline" wrapperStyle={{ fontSize: 13 }} />
              <Line type="monotone" dataKey="national" name="France" stroke={ENCRE} strokeWidth={2} dot={false} isAnimationActive={false} />
              {dep && <Line type="monotone" dataKey="departement" name={`Département ${dep}`} stroke={ORANGE} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="note">Moyenne {hist.donnees?.pas === "semaine" ? "hebdomadaire" : "journalière"} calculée par Python sur la base PostgreSQL.</p>
      </article>

      <article className="bloc">
        <h3>Prévision à 7 jours · {dep ? `département ${dep}` : "France"}</h3>
        <Etat {...prev} periode="toutes les 5 minutes" />
        {prev.donnees && prev.donnees.lignes.length > 0 ? (
          <table>
            <thead><tr><th>Carburant</th><th className="num">Dernier prix</th><th className="num">Prévu le {jourCourt(prev.donnees.lignes[0].date_cible)}</th><th className="num">Écart</th><th className="num">Erreur habituelle</th></tr></thead>
            <tbody>
              {prev.donnees.lignes.map((l) => {
                const e = (l.prix_prevu - l.prix_dernier) * 100;
                return (
                  <tr key={l.carburant} className={l.carburant === carburant ? "choisi" : undefined}>
                    <td>{l.carburant}</td>
                    <td className="num">{euros(l.prix_dernier)}</td>
                    <td className="num"><strong>{euros(l.prix_prevu)}</strong></td>
                    <td className="num">{l.reference ? "stable" : `${e > 0 ? "+" : ""}${e.toFixed(1).replace(".", ",")} cts`}</td>
                    <td className="num">± {l.erreur_cts?.toFixed(1).replace(".", ",") ?? "—"} cts</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : !prev.erreur && <p className="note">Aucune prévision pour cette zone.</p>}
        <p className="note">« Stable » : aucun modèle ne fait mieux que « le prix ne change pas ».</p>
      </article>
    </div>
  );
}
