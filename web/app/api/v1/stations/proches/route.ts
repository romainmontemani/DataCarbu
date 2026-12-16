import type { NextRequest } from "next/server";
import { lireMoment, lirePosition, repondre } from "@/lib/api";
import { stationsProches } from "@/lib/donnees";

export const dynamic = "force-dynamic";

// GET /api/v1/stations/proches?lat=45.76&lon=4.83&rayon=5 : stations du rayon, prix de chaque carburant et date
export async function GET(req: NextRequest) {
  return repondre("stations/proches", async () => {
    const q = req.nextUrl.searchParams;
    const { lat, lon, rayon } = lirePosition(q);
    return stationsProches(lat, lon, rayon, lireMoment(q));
  });
}
