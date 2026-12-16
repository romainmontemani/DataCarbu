import "server-only";

// Géocodage par la Base Adresse Nationale (api-adresse.data.gouv.fr) : service public, gratuit, sans clé.
// Seule l'adresse saisie est envoyée, jamais l'identité de l'utilisateur.
export type Lieu = { libelle: string; lat: number; lon: number; score: number; code_commune: string | null; departement: string | null };

export async function geocoder(adresse: string): Promise<Lieu[]> {
  const url = new URL("https://api-adresse.data.gouv.fr/search/");
  url.searchParams.set("q", adresse);
  url.searchParams.set("limit", "5");
  const r = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(`géocodage : HTTP ${r.status}`);
  const d = (await r.json()) as { features: { geometry: { coordinates: [number, number] }; properties: Record<string, unknown> }[] };
  return d.features.map((f) => ({
    libelle: String(f.properties.label ?? ""),
    lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
    score: Math.round(Number(f.properties.score ?? 0) * 100) / 100,
    code_commune: (f.properties.citycode as string) ?? null,
    departement: typeof f.properties.context === "string" ? f.properties.context.split(",")[0].trim() : null,
  }));
}
