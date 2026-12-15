import { NextResponse, type NextRequest } from "next/server";
import { resumePrix } from "@/lib/donnees";
import { estCarburant, estDepartement } from "@/lib/prix";

export const dynamic = "force-dynamic";

// GET /api/v1/prix?carburant=Gazole&dep=75
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const carburant = q.get("carburant") ?? "Gazole";
  const dep = q.get("dep") || null;
  if (!estCarburant(carburant)) return NextResponse.json({ erreur: "carburant inconnu" }, { status: 400 });
  if (dep !== null && !estDepartement(dep)) return NextResponse.json({ erreur: "département inconnu" }, { status: 400 });
  try {
    return NextResponse.json(await resumePrix(carburant, dep), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("prix", e);
    return NextResponse.json({ erreur: "base de données indisponible" }, { status: 503 });
  }
}
