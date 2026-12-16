import type { NextRequest } from "next/server";
import { lireCarburant, lireMoment, lirePosition, repondre } from "@/lib/api";
import { moinsChere } from "@/lib/donnees";

export const dynamic = "force-dynamic";

// GET /api/v1/stations/moins-chere?lat=…&lon=…&rayon=10&carburant=Gazole&moment=2027-01-04T08:00
// Hors ruptures, fermetures temporaires et stations fermées au moment demandé.
export async function GET(req: NextRequest) {
  return repondre("stations/moins-chere", async () => {
    const q = req.nextUrl.searchParams;
    const { lat, lon, rayon } = lirePosition(q);
    return moinsChere(lat, lon, rayon, lireCarburant(q), lireMoment(q));
  });
}
