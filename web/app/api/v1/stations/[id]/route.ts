import type { NextRequest } from "next/server";
import { ErreurParam, repondre } from "@/lib/api";
import { prixStation } from "@/lib/donnees";

export const dynamic = "force-dynamic";

// GET /api/v1/stations/69003001 : prix en temps réel d'une station, horaires, ruptures
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return repondre("stations/id", async () => {
    const { id } = await ctx.params;
    if (!/^\d{4,10}$/.test(id)) throw new ErreurParam("identifiant de station invalide");
    return prixStation(Number(id));
  });
}
