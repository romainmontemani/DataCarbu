import { NextResponse, type NextRequest } from "next/server";
import { stationsCarte } from "@/lib/donnees";
import { estCarburant } from "@/lib/prix";

export const dynamic = "force-dynamic";

// GET /api/v1/stations?carburant=Gazole : stations géolocalisées et leur dernier prix valide
export async function GET(req: NextRequest) {
  const carburant = req.nextUrl.searchParams.get("carburant") ?? "Gazole";
  if (!estCarburant(carburant)) return NextResponse.json({ erreur: "carburant inconnu" }, { status: 400 });
  try {
    return NextResponse.json(await stationsCarte(carburant), { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (e) {
    console.error("stations", e);
    return NextResponse.json({ erreur: "base de données indisponible" }, { status: 503 });
  }
}
