import { NextResponse } from "next/server";
import { etatPipeline } from "@/lib/donnees";

export const dynamic = "force-dynamic";

// GET /api/v1/etat : fraîcheur des données (pipeline temps réel et chargement quotidien)
export async function GET() {
  try {
    return NextResponse.json(await etatPipeline(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("etat", e);
    return NextResponse.json({ erreur: "base de données indisponible" }, { status: 503 });
  }
}
