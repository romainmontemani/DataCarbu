import { repondre } from "@/lib/api";
import { indicateursRegions } from "@/lib/donnees";

export const dynamic = "force-dynamic";

// GET /api/v1/indicateurs : moyennes nationales, et par région et carburant (rapport hebdomadaire)
export async function GET() {
  return repondre("indicateurs", indicateursRegions);
}
