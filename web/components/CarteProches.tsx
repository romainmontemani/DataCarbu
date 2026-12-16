"use client";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import { euros } from "@/lib/prix";
import { dateHeure, km, OUVERTURE } from "@/lib/affichage";
import type { StationProche } from "@/lib/donnees";

function popup(s: StationProche): HTMLElement {
  // construit en DOM (textContent) : aucune donnée n'est interprétée comme du HTML
  const div = document.createElement("div");
  const ligne = (t: string, balise = "div") => { const e = document.createElement(balise); e.textContent = t; div.appendChild(e); };
  ligne(`${s.adresse}, ${s.ville}`, "strong");
  ligne(`${km(s.distance_km)} · ${OUVERTURE[s.ouverture].picto} ${OUVERTURE[s.ouverture].mot}${s.fermeture_temporaire ? " · fermeture temporaire" : ""}`);
  for (const p of s.prix)
    ligne(`${p.carburant} : ${euros(p.prix)}${p.rupture ? " (rupture)" : ""} — ${dateHeure(p.maj)}`);
  return div;
}

function Points({ centre, stations, meilleure }: { centre: [number, number]; stations: StationProche[]; meilleure: number | null }) {
  const carte = useMap();
  const rendu = useMemo(() => L.canvas({ padding: 0.5 }), []);
  useEffect(() => {
    const g = L.layerGroup();
    L.circleMarker(centre, { renderer: rendu, radius: 6, color: "#141414", weight: 3, fillOpacity: 0 }).bindTooltip("Point recherché").addTo(g);
    for (const s of stations) {
      const top = s.id === meilleure;
      L.circleMarker([s.lat, s.lon], {
        renderer: rendu, radius: top ? 10 : 6, color: "#141414", weight: top ? 3 : 1,
        fillColor: s.ouverture === "fermee" || s.fermeture_temporaire ? "#FAF7F2" : "#B8410A", fillOpacity: 1,
      }).bindPopup(() => popup(s)).addTo(g);
    }
    g.addTo(carte);
    const pts = [centre, ...stations.map((s) => [s.lat, s.lon] as [number, number])];
    carte.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 14 });
    return () => { g.remove(); };
  }, [centre, stations, meilleure, carte, rendu]);
  return null;
}

export default function CarteProches(p: { centre: [number, number]; stations: StationProche[]; meilleure: number | null }) {
  return (
    <div>
      <MapContainer className="carte" center={p.centre} zoom={12} scrollWheelZoom preferCanvas>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' maxZoom={19} />
        <Points {...p} />
      </MapContainer>
      <div className="legende" aria-label="Légende">
        <span className="legende-item"><i style={{ background: "#B8410A" }} />Ouverte ou horaires inconnus</span>
        <span className="legende-item"><i style={{ background: "#FAF7F2" }} />Fermée à cette heure</span>
        <span className="legende-item"><i style={{ background: "#B8410A", width: 20, height: 20, borderWidth: 3 }} />Moins chère du rayon</span>
        <span className="legende-item"><i style={{ background: "transparent", borderWidth: 3 }} />Point recherché</span>
      </div>
    </div>
  );
}
