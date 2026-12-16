"use client";
import { useState } from "react";
import EnTete from "@/components/EnTete";
import RechercheAdresse, { type Lieu } from "@/components/RechercheAdresse";
import { CARBURANTS, euros, type Carburant } from "@/lib/prix";
import { centimes, dateHeure, km, montant } from "@/lib/affichage";

type Reponse = {
  reference?: string; raison?: string;
  station?: { adresse: string; ville: string; distance_km: number };
  simulation: null | { litres_par_mois: number; prix_reference: number; prix_choisi: number; economie_par_litre: number; economie_mensuelle: number; economie_annuelle: number };
};

export default function Simulateur() {
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [res, setRes] = useState<Reponse | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const calculer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!lieu) return setErreur("Choisissez d’abord une adresse de dépôt.");
    const f = new FormData(e.currentTarget);
    const q = new URLSearchParams({
      lat: lieu.lat.toFixed(5), lon: lieu.lon.toFixed(5), rayon: String(f.get("rayon")), carburant: String(f.get("carburant")),
      vehicules: String(f.get("vehicules")), km: String(f.get("km")), conso: String(f.get("conso")),
    });
    setErreur(null);
    const r = await fetch(`/api/v1/simulateur?${q}`).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!r?.ok) { setRes(null); return setErreur(j?.erreur ?? "Simulation indisponible."); }
    setRes(j);
  };

  const s = res?.simulation;
  return (
    <>
      <EnTete sousTitre="Combien votre flotte économise en choisissant la bonne station" />
      <main>
        <section aria-labelledby="t-depot">
          <h2 id="t-depot">1. Votre dépôt</h2>
          <RechercheAdresse choisir={setLieu} />
          {lieu && <p className="note">Dépôt : {lieu.libelle}</p>}
        </section>
        <section aria-labelledby="t-flotte">
          <h2 id="t-flotte">2. Votre flotte</h2>
          <form className="formulaire bloc" onSubmit={calculer}>
            <label>Véhicules<input name="vehicules" type="number" min={1} max={10000} defaultValue={10} required /></label>
            <label>Km par véhicule et par mois<input name="km" type="number" min={0} max={50000} defaultValue={3000} required /></label>
            <label>Consommation (L/100 km)<input name="conso" type="number" min={1} max={60} step={0.1} defaultValue={7} required /></label>
            <label>Carburant
              <select name="carburant" defaultValue="Gazole">{CARBURANTS.map((c: Carburant) => <option key={c}>{c}</option>)}</select>
            </label>
            <label>Rayon autour du dépôt
              <select name="rayon" defaultValue="10">{[2, 5, 10, 20, 50].map((r) => <option key={r} value={r}>{r} km</option>)}</select>
            </label>
            <button className="principal">Calculer</button>
          </form>
          {erreur && <p className="alerte" role="alert">{erreur}</p>}
        </section>
        {res && (
          <section aria-labelledby="t-res">
            <h2 id="t-res">3. Économie estimée</h2>
            {!s && <p className="alerte">{res.raison ?? "Pas de station comparable."}</p>}
            {s && res.station && (
              <div className="bloc">
                <p className="chiffre">{montant(s.economie_mensuelle)} <span className="note">par mois · {montant(s.economie_annuelle)} par an</span></p>
                <table>
                  <tbody>
                    <tr><th scope="row">Litres consommés par mois</th><td className="num">{s.litres_par_mois.toLocaleString("fr-FR")} L</td></tr>
                    <tr><th scope="row">Prix moyen du rayon (stations ouvertes, sans rupture)</th><td className="num">{euros(s.prix_reference)}</td></tr>
                    <tr><th scope="row">Station conseillée : {res.station.adresse}, {res.station.ville} ({km(res.station.distance_km)})</th><td className="num">{euros(s.prix_choisi)}</td></tr>
                    <tr><th scope="row">Écart par litre</th><td className="num">{centimes(s.economie_par_litre)}</td></tr>
                  </tbody>
                </table>
                <p className="note">Hypothèse : tous les pleins faits à la station conseillée au lieu d’une station moyenne du rayon, prix d’aujourd’hui constants. Données au {dateHeure(res.reference)}.</p>
              </div>
            )}
          </section>
        )}
      </main>
      <footer>Données : prix-carburants.gouv.fr (licence ouverte) · adresses : Base Adresse Nationale.</footer>
    </>
  );
}
