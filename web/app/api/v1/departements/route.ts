import { NextResponse } from "next/server";
import { departements } from "@/lib/donnees";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await departements());
  } catch (e) {
    console.error("departements", e);
    return NextResponse.json({ erreur: "base de données indisponible" }, { status: 503 });
  }
}
