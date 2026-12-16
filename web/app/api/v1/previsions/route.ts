import type { NextRequest } from "next/server";
import { lireCarburant, lireZone, repondre } from "@/lib/api";
import { previsions } from "@/lib/donnees";

export const dynamic = "force-dynamic";

// GET /api/v1/previsions?carburant=Gazole&zone=69 : prévision à 7 jours du modèle retenu, tendance (INV-5)
export async function GET(req: NextRequest) {
  return repondre("previsions", async () => {
    const q = req.nextUrl.searchParams;
    return previsions(lireCarburant(q), lireZone(q));
  });
}
