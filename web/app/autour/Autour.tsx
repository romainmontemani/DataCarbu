"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import EnTete from "@/components/EnTete";
import RechercheAdresse, { type Lieu } from "@/components/RechercheAdresse";
import { useJson } from "@/components/useJson";
import { CARBURANTS, euros, type Carburant } from "@/lib/prix";
import { centimes, dateCourte, dateHeure, km, OUVERTURE, TENDANCE, zoneDeLieu } from "@/lib/affichage";
import type { StationProche } from "@/lib/donnees";

const CarteProches = dynamic(() => import("@/components/CarteProches"), {
  ssr: false, loading: () => <div className="carte carte-attente">Chargement de la carte…</div>,
});

type Proches = { reference: string; stations: StationProche[] };
type Station = StationProche & { prix_carburant: number; maj: string };
type MoinsChere = {
  reference: string; moyenne_zone: number | null; stations_comparees: number;
  exclues: { rupture: number; fermeture_temporaire: number; fermee_a_cette_heure: number };
  meilleure: Station | null; suivantes: Station[];
};
type Previsions = { zone: string; lignes: { date_cible: string; prix_prevu: number; prix_dernier: number | null; date_donnees: string; variation: number | null; tendance: "stable" | "hausse" | "baisse"; mae_centimes: number; modele: string }[] };

const RAYONS = [2, 5, 10, 20, 50];

export default function Autour() {
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [carburant, setCarburant] = useState<Carburant>("Gazole");
  const [rayon, setRayon] = useState(5);
  const [moment, setMoment] = useState("");   // vide = maintenant

  const pos = lieu ? `lat=${lieu.lat.toFixed(5)}&lon=${lieu.lon.toFixed(5)}&rayon=${rayon}` : null;
  const quand = moment ? `&moment=${encodeURIComponent(new Date(moment).toISOString())}` : "";
  const proches = useJson<Proches>(pos && `/api/v1/stations/proches?${pos}${quand}`);
  const moins = useJson<MoinsChere>(pos && `/api/v1/stations/moins-chere?${pos}&carburant=${carburant}${quand}`);
  const zone = zoneDeLieu(lieu?.departement);
  const prev = useJson<Previsions>(lieu ? `/api/v1/previsions?carburant=${carburant}&zone=${zone}` : null);
  const m = moins.donnees;

  return (
    <>
      <EnTete sousTitre="Stations autour d’une adresse : prix, ouverture, prévision" />
      <main>
        <section aria-labelledby="t-lieu">
          <h2 id="t-lieu">Où cherchez-vous ?</h2>
          <RechercheAdresse choisir={setLieu} />
          <div className="formulaire" style={{ marginTop: 12 }}>
            <label>Carburant
              <select value={carburant} onChange={(e) => setCarburant(e.target.value as Carburant)}>
                {CARBURANTS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Rayon
              <select value={rayon} onChange={(e) => setRayon(Number(e.target.value))}>
                {RAYONS.map((r) => <option key={r} value={r}>{r} km</option>)}
              </select>
            </label>
            <label>Passage prévu (vide = maintenant)
              <input type="datetime-local" value={moment} onChange={(e) => setMoment(e.target.value)} />
            </label>
          </div>
          {lieu && <p className="note">Point recherché : {lieu.libelle}</p>}
        </section>

        {lieu && (
          <>
            <section aria-labelledby="t-meilleure">
              <h2 id="t-meilleure">Station la moins chère · {carburant} · {rayon} km</h2>
              {moins.erreur && <p className="alerte">{moins.erreur}</p>}
              {m && !m.meilleure && <p className="alerte">Aucune station ouverte avec du {carburant} dans ce rayon : élargissez le rayon.</p>}
              {m?.meilleure && (
                <div className="bloc">
                  <p className="chiffre">{euros(m.meilleure.prix_carburant)} <span className="note">le litre</span></p>
                  <p><strong>{m.meilleure.adresse}, {m.meilleure.ville}</strong> · {km(m.meilleure.distance_km)} ·{" "}
                    <span className="etat-mot"><b aria-hidden>{OUVERTURE[m.meilleure.ouverture].picto}</b>{OUVERTURE[m.meilleure.ouverture].mot}</span></p>
                  <p className="note">
                    {m.moyenne_zone != null && <>Moyenne du rayon : {euros(m.moyenne_zone)}, soit {centimes(m.moyenne_zone - m.meilleure.prix_carburant)} de moins par litre. </>}
                    Prix mis à jour le {dateHeure(m.meilleure.maj)}.
                  </p>
                  <p className="note">
                    {m.stations_comparees} stations comparées ; écartées : {m.exclues.rupture} en rupture de {carburant},{" "}
                    {m.exclues.fermeture_temporaire} en fermeture temporaire, {m.exclues.fermee_a_cette_heure} fermées à cette heure.
                  </p>
                  {m.suivantes.length > 0 && (
                    <table>
                      <caption>Autres stations les moins chères</caption>
                      <thead><tr><th>Station</th><th className="num">Distance</th><th className="num">Prix</th><th>Ouverture</th></tr></thead>
                      <tbody>{m.suivantes.map((s) => (
                        <tr key={s.id}><td>{s.adresse}, {s.ville}</td><td className="num">{km(s.distance_km)}</td>
                          <td className="num">{euros(s.prix_carburant)}</td><td>{OUVERTURE[s.ouverture].mot}</td></tr>
                      ))}</tbody>
                    </table>
                  )}
                </div>
              )}
            </section>

            <section aria-labelledby="t-carte">
              <h2 id="t-carte">Carte des stations · tous carburants</h2>
              {proches.erreur && <p className="alerte">{proches.erreur}</p>}
              {proches.donnees && (
                <>
                  <CarteProches centre={[lieu.lat, lieu.lon]} stations={proches.donnees.stations} meilleure={m?.meilleure?.id ?? null} />
                  <p className="note">{proches.donnees.stations.length} stations dans un rayon de {rayon} km. Cliquer une station : prix de chaque carburant et date de mise à jour.</p>
                </>
              )}
            </section>

            <section aria-labelledby="t-prev">
              <h2 id="t-prev">Prévision à 7 jours · {carburant} · {zone === "FR" ? "France" : `département ${zone}`}</h2>
              {prev.erreur && <p className="alerte">{prev.erreur}</p>}
              {prev.donnees && prev.donnees.lignes.length === 0 && <p className="note">Pas de prévision calculée pour cette zone.</p>}
              {prev.donnees && prev.donnees.lignes.length > 0 && (() => {
                const l = prev.donnees.lignes;
                const fin = l[l.length - 1];
                return (
                  <div className="bloc">
                    <p className="chiffre"><span aria-hidden>{TENDANCE[fin.tendance].picto} </span>{TENDANCE[fin.tendance].mot}{" "}
                      <span className="note">{fin.tendance === "stable" ? "— inutile d’attendre pour faire le plein" : `de ${centimes(Math.abs(fin.variation ?? 0))} d’ici le ${dateCourte(fin.date_cible)}`}</span></p>
                    <table>
                      <thead><tr><th>Jour</th><th className="num">Prix prévu</th><th className="num">Écart au dernier prix</th><th>Tendance</th></tr></thead>
                      <tbody>{l.map((x) => (
                        <tr key={x.date_cible}><td>{dateCourte(x.date_cible)}</td><td className="num">{euros(x.prix_prevu)}</td>
                          <td className="num">{x.variation == null ? "—" : centimes(x.variation)}</td><td>{TENDANCE[x.tendance].mot}</td></tr>
                      ))}</tbody>
                    </table>
                    <p className="note">Données du {dateCourte(fin.date_donnees)} · « stable » quand l’écart prévu est inférieur à l’erreur du modèle ({fin.mae_centimes.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} cts). L’historique des prix est sur la vue nationale.</p>
                  </div>
                );
              })()}
            </section>

            {proches.donnees && proches.donnees.stations.length > 0 && (
              <section aria-labelledby="t-liste">
                <h2 id="t-liste">Toutes les stations du rayon</h2>
                <table>
                  <thead><tr><th>Station</th><th className="num">Distance</th><th>Ouverture</th>{CARBURANTS.map((c) => <th key={c} className="num">{c}</th>)}</tr></thead>
                  <tbody>{proches.donnees.stations.map((s) => (
                    <tr key={s.id} className={s.id === m?.meilleure?.id ? "choisi" : undefined}>
                      <td>{s.adresse}, {s.ville}{s.fermeture_temporaire && <span className="etiquette">fermeture temporaire</span>}</td>
                      <td className="num">{km(s.distance_km)}</td>
                      <td>{OUVERTURE[s.ouverture].mot}</td>
                      {CARBURANTS.map((c) => {
                        const p = s.prix.find((x) => x.carburant === c);
                        return <td key={c} className="num" title={p ? `mis à jour le ${dateHeure(p.maj)}` : undefined}>{p ? (p.rupture ? "rupture" : euros(p.prix)) : "—"}</td>;
                      })}
                    </tr>
                  ))}</tbody>
                </table>
                <p className="note">Survoler un prix pour voir sa date de mise à jour. Données officielles au {dateHeure(proches.donnees.reference)}.</p>
              </section>
            )}
          </>
        )}
      </main>
      <footer>Données : prix-carburants.gouv.fr (licence ouverte) · adresses : Base Adresse Nationale · fond de carte © OpenStreetMap.</footer>
    </>
  );
}
