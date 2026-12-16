import type { NextRequest } from "next/server";
import { ErreurParam, lireCarburant, lirePosition, repondre } from "@/lib/api";
import { moinsChere } from "@/lib/donnees";
import { simulerEconomies } from "@/lib/geo";

export const dynamic = "force-dynamic";

function borne(q: URLSearchParams, nom: string, min: number, max: number, defaut: number) {
  const v = q.get(nom) == null ? defaut : Number(q.get(nom));
  if (!Number.isFinite(v) || v < min || v > max) throw new ErreurParam(`${nom} entre ${min} et ${max}`);
  return v;
}

// GET /api/v1/simulateur?vehicules=10&km=3000&conso=7&carburant=Gazole&lat=…&lon=…&rayon=10
// Compare le prix moyen de la zone au prix de la station la moins chère, ouverte, sans rupture.
export async function GET(req: NextRequest) {
  return repondre("simulateur", async () => {
    const q = req.nextUrl.searchParams;
    const { lat, lon, rayon } = lirePosition(q);
    const carburant = lireCarburant(q);
    const vehicules = borne(q, "vehicules", 1, 10_000, 10);
    const km = borne(q, "km", 0, 50_000, 3000);
    const conso = borne(q, "conso", 1, 60, 7);
    const m = await moinsChere(lat, lon, rayon, carburant);
    if (!m.meilleure || m.moyenne_zone == null) return { carburant, rayon_km: rayon, simulation: null, raison: "aucune station comparable dans ce rayon" };
    return {
      carburant, rayon_km: rayon, reference: m.reference,
      station: { id: m.meilleure.id, adresse: m.meilleure.adresse, ville: m.meilleure.ville, distance_km: m.meilleure.distance_km },
      hypotheses: { vehicules, km_par_mois: km, conso_l_100: conso },
      simulation: simulerEconomies({ vehicules, km_par_mois: km, conso_l_100: conso, prix_reference: m.moyenne_zone, prix_choisi: m.meilleure.prix_carburant }),
    };
  });
}
