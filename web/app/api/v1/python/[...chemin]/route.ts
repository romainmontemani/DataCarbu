import { NextResponse, type NextRequest } from "next/server";
import { urlPython } from "@/lib/python";

export const dynamic = "force-dynamic";

// GET /api/v1/python/direct?carburant=Gazole&dep=75 → service Python, route /api/direct
export async function GET(req: NextRequest, ctx: { params: Promise<{ chemin: string[] }> }) {
  const { chemin } = await ctx.params;
  const url = urlPython(process.env.PYTHON_API_URL ?? "http://127.0.0.1:5000", chemin, req.nextUrl.searchParams);
  if (!url) return NextResponse.json({ erreur: "route inconnue" }, { status: 404 });
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
    const corps = await r.json();
    return NextResponse.json(corps, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { erreur: "Service Python injoignable. Lancer : cd etl && python app_flotte/app.py" },
      { status: 502 });
  }
}
