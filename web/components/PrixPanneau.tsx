"use client";
import { CARBURANTS, euros, type Carburant } from "@/lib/prix";
import { useJson } from "./useJson";

type Resume = {
  reference: string;
  national: { carburant: Carburant; prix: number | null; stations: number }[];
  departement: null | {
    code: string; nom: string; prix: number | null; stations: number;
    moins_cheres: { id: number; adresse: string; ville: string; cp: string; prix: number; maj: string; autoroute: boolean }[];
  };
};

const date = (s: string) => new Date(s).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const dateHeure = (s: string) => new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function PrixPanneau({ carburant, dep, choisir }:
  { carburant: Carburant; dep: string | null; choisir: (c: Carburant) => void }) {
  const q = new URLSearchParams({ carburant, ...(dep ? { dep } : {}) });
  const { donnees: d, erreur, chargement } = useJson<Resume>(`/api/v1/prix?${q}`, 2 * 60_000);

  if (erreur) return <p className="alerte">{erreur}</p>;
  if (!d) return <p className="note">Chargement des prix…</p>;

  const nat = d.national.find((n) => n.carburant === carburant)?.prix ?? null;
  const dp = d.departement;
  const ecart = dp?.prix != null && nat != null ? dp.prix - nat : null;

  return (
    <div aria-busy={chargement}>
      <p className="note">Moyenne des derniers prix valides (moins de 14 jours) ; dernier prix reçu le {date(d.reference)}. Actualisé toutes les 2 minutes. Cliquer un carburant pour le choisir.</p>
      <div className="tuiles">
        {CARBURANTS.map((c) => {
          const n = d.national.find((x) => x.carburant === c);
          return (
            <button key={c} className={`tuile${c === carburant ? " active" : ""}`} onClick={() => choisir(c)}
              aria-pressed={c === carburant}>
              <span className="tuile-nom">{c}</span>
              <span className="tuile-prix">{euros(n?.prix)}</span>
              <span className="tuile-sous">{n?.stations.toLocaleString("fr-FR")} stations</span>
            </button>
          );
        })}
      </div>

      {dp && (
        <div className="bloc">
          <h3>{dp.nom} ({dp.code}) · {carburant}</h3>
          <p className="chiffre">
            {euros(dp.prix)} <span className="note">en moyenne sur {dp.stations} stations
              {ecart != null && <> · {ecart > 0 ? "+" : ""}{(ecart * 100).toFixed(1).replace(".", ",")} cts par rapport à la France</>}
            </span>
          </p>
          {dp.moins_cheres.length > 0 ? (
            <table>
              <caption>Les {dp.moins_cheres.length} stations les moins chères</caption>
              <thead><tr><th>#</th><th>Adresse</th><th>Commune</th><th className="num">Prix</th><th>Mis à jour</th></tr></thead>
              <tbody>
                {dp.moins_cheres.map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td>
                    <td>{s.adresse}{s.autoroute && <span className="etiquette">autoroute</span>}</td>
                    <td>{s.cp} {s.ville}</td>
                    <td className="num"><strong>{euros(s.prix)}</strong></td>
                    <td>{dateHeure(s.maj)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="note">Aucune station avec un prix valide pour ce carburant.</p>}
        </div>
      )}
      {!dp && <p className="note">Choisir un département pour voir ses stations les moins chères.</p>}
    </div>
  );
}
