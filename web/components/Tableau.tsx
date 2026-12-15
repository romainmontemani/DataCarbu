"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { CARBURANTS, type Carburant } from "@/lib/prix";
import PrixPanneau from "./PrixPanneau";
import GraphiquesPython from "./GraphiquesPython";
import EtatPipeline from "./EtatPipeline";

// Leaflet a besoin du navigateur : la carte n'est jamais rendue côté serveur.
const Carte = dynamic(() => import("./Carte"), {
  ssr: false,
  loading: () => <div className="carte carte-attente">Chargement de la carte…</div>,
});

type Dep = { code: string; nom: string };

export default function Tableau({ departements }: { departements: Dep[] }) {
  const [carburant, setCarburant] = useState<Carburant>("Gazole");
  const [dep, setDep] = useState<string>("");

  return (
    <>
      <header className="entete">
        <div className="marque">
          <h1>Plein Carbu</h1>
          <p>Prix des carburants en France : stations, carte et tendances</p>
          <EtatPipeline />
        </div>
        <nav aria-label="Sections">
          <a href="#prix">Prix</a><a href="#carte">Carte</a><a href="#graphiques">Graphiques</a>
        </nav>
      </header>

      <div className="filtres" role="group" aria-label="Filtres">
        <label>Carburant
          <select value={carburant} onChange={(e) => setCarburant(e.target.value as Carburant)}>
            {CARBURANTS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Département
          <select value={dep} onChange={(e) => setDep(e.target.value)}>
            <option value="">France entière</option>
            {departements.map((d) => <option key={d.code} value={d.code}>{d.code} · {d.nom}</option>)}
          </select>
        </label>
      </div>

      <main>
        <section id="prix" aria-labelledby="t-prix">
          <h2 id="t-prix">Prix</h2>
          <PrixPanneau carburant={carburant} dep={dep || null} choisir={setCarburant} />
        </section>
        <section id="carte" aria-labelledby="t-carte">
          <h2 id="t-carte">Carte des stations · {carburant}</h2>
          <Carte carburant={carburant} dep={dep || null} />
        </section>
        <section id="graphiques" aria-labelledby="t-graph">
          <h2 id="t-graph">Graphiques en temps réel</h2>
          <GraphiquesPython carburant={carburant} dep={dep || null} />
        </section>
      </main>
      <footer>Données : prix-carburants.gouv.fr (licence ouverte). Fond de carte © les contributeurs OpenStreetMap.</footer>
    </>
  );
}
