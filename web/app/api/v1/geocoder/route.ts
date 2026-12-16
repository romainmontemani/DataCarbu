import type { NextRequest } from "next/server";
import { geocoder } from "@/lib/adresse";
import { ErreurParam, repondre } from "@/lib/api";

export const dynamic = "force-dynamic";

// GET /api/v1/geocoder?adresse=12 rue de la République, Lyon : 5 lieux au plus, du plus probable au moins probable
export async function GET(req: NextRequest) {
  return repondre("geocoder", async () => {
    const a = (req.nextUrl.searchParams.get("adresse") ?? "").trim();
    if (a.length < 3 || a.length > 200) throw new ErreurParam("adresse entre 3 et 200 caractères");
    return { adresse: a, lieux: await geocoder(a) };
  });
}
