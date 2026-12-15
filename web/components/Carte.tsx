"use client";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import { RAMPE, classe, euros, type Carburant } from "@/lib/prix";
import { useJson } from "./useJson";

// [lat, lon, prix, id, commune, adresse, maj, dep]
type Station = [number, number, number, number, string, string, string, string | null];
type Reponse = { reference: string; seuils: number[]; stations: Station[] };

const CENTRE: L.LatLngTuple = [46.6, 2.5];

function popup(s: Station): HTMLElement {
  // construit en DOM (textContent) : aucune donnée n'est interprétée comme du HTML
  const div = document.createElement("div");
  const ligne = (texte: string, gras = false) => {
    const p = document.createElement(gras ? "strong" : "div");
    p.textContent = texte;
    div.appendChild(p);
  };
  ligne(euros(s[2]), true);
  ligne(s[5]);
  ligne(s[4]);
  ligne(`Mis à jour le ${new Date(s[6]).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}`);
  return div;
}

function Points({ donnees, dep }: { donnees: Reponse; dep: string | null }) {
  const carte = useMap();
  const rendu = useMemo(() => L.canvas({ padding: 0.5 }), []);
  const couche = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    couche.current?.remove();
    const g = L.layerGroup();
    for (const s of donnees.stations) {
      const k = classe(s[2], donnees.seuils);
      L.circleMarker([s[0], s[1]], {
        renderer: rendu, radius: dep && s[7] === dep ? 7 : 4.5,
        color: "#141414", weight: 0.8, opacity: 0.55, fillColor: RAMPE[k], fillOpacity: 0.95,
      }).bindPopup(() => popup(s)).addTo(g);
    }
    g.addTo(carte);
    couche.current = g;
    return () => { g.remove(); };
  }, [donnees, dep, carte, rendu]);

  useEffect(() => {
    const ici = dep ? donnees.stations.filter((s) => s[7] === dep) : [];
    if (ici.length) carte.fitBounds(L.latLngBounds(ici.map((s) => [s[0], s[1]] as L.LatLngTuple)), { padding: [24, 24], maxZoom: 11 });
    else carte.setView(CENTRE, 6);
  }, [dep, donnees, carte]);

  return null;
}

export default function Carte({ carburant, dep }: { carburant: Carburant; dep: string | null }) {
  const { donnees, erreur } = useJson<Reponse>(`/api/v1/stations?carburant=${carburant}`, 5 * 60_000);
  const s = donnees?.seuils ?? [];
  const bornes = s.length === 4
    ? [`≤ ${euros(s[0])}`, `${euros(s[0])} – ${euros(s[1])}`, `${euros(s[1])} – ${euros(s[2])}`, `${euros(s[2])} – ${euros(s[3])}`, `> ${euros(s[3])}`]
    : [];

  return (
    <div>
      {erreur && <p className="alerte">{erreur}</p>}
      <MapContainer className="carte" center={CENTRE} zoom={6} scrollWheelZoom preferCanvas>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          maxZoom={19}
        />
        {donnees && <Points donnees={donnees} dep={dep} />}
      </MapContainer>
      <div className="legende" aria-label="Légende des prix">
        <span className="note">{donnees ? `${donnees.stations.length.toLocaleString("fr-FR")} stations · prix au litre, 5 groupes de taille égale :` : "Chargement des stations…"}</span>
        {bornes.map((b, i) => (
          <span key={i} className="legende-item"><i style={{ background: RAMPE[i] }} />{b}</span>
        ))}
      </div>
      <p className="note">Plus la couleur est foncée, plus le prix est élevé. Cliquer une station pour voir son prix et son adresse. Les départements d’outre-mer sont visibles en dézoomant.</p>
    </div>
  );
}
