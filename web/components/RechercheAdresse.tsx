"use client";
import { useState } from "react";

export type Lieu = { libelle: string; lat: number; lon: number; departement: string | null };

/** Saisie d'une adresse (Base Adresse Nationale via /api/v1/geocoder) ou de la position de l'appareil. */
export default function RechercheAdresse({ choisir }: { choisir: (l: Lieu) => void }) {
  const [texte, setTexte] = useState("");
  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const chercher = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const r = await fetch(`/api/v1/geocoder?adresse=${encodeURIComponent(texte)}`).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!r?.ok) return setMsg(j?.erreur ?? "Recherche indisponible.");
    if (!j.lieux.length) return setMsg("Adresse introuvable : précisez la commune.");
    setLieux(j.lieux);
    choisir(j.lieux[0]);
  };

  const position = () => {
    if (!navigator.geolocation) return setMsg("Position indisponible sur cet appareil.");
    navigator.geolocation.getCurrentPosition(
      (p) => { setLieux([]); choisir({ libelle: "Ma position", lat: p.coords.latitude, lon: p.coords.longitude, departement: null }); },
      () => setMsg("Position refusée : saisissez une adresse."),
      { timeout: 10_000 },
    );
  };

  return (
    <div>
      <form className="formulaire" onSubmit={chercher} role="search">
        <label className="large">Adresse, commune ou code postal
          <input value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="ex. place Bellecour, Lyon" minLength={3} maxLength={200} required />
        </label>
        <button className="principal">Chercher</button>
        <button type="button" className="secondaire" onClick={position}>Utiliser ma position</button>
      </form>
      {lieux.length > 1 && (
        <p className="note">Autres résultats :{" "}
          {lieux.slice(1).map((l) => (
            <button key={l.libelle} type="button" className="lien" onClick={() => choisir(l)}>{l.libelle}</button>
          ))}
        </p>
      )}
      {msg && <p className="alerte" role="alert">{msg}</p>}
    </div>
  );
}
