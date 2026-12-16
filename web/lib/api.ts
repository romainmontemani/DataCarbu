import { NextResponse } from "next/server";
import { RAYON_MAX_KM, estPosition } from "./geo";
import { estCarburant, estDepartement, type Carburant } from "./prix";

// Validation commune des paramètres d'API : une erreur = code HTTP + {"erreur": "..."} (CLAUDE.md).
export class ErreurParam extends Error {}

export const erreur = (message: string, status = 400) => NextResponse.json({ erreur: message }, { status });

export function lirePosition(q: URLSearchParams) {
  const lat = Number(q.get("lat")), lon = Number(q.get("lon"));
  if (!q.get("lat") || !q.get("lon") || !estPosition(lat, lon)) throw new ErreurParam("position invalide (lat, lon)");
  const rayon = q.get("rayon") == null ? 10 : Number(q.get("rayon"));
  if (!Number.isFinite(rayon) || rayon <= 0 || rayon > RAYON_MAX_KM) throw new ErreurParam(`rayon entre 0 et ${RAYON_MAX_KM} km`);
  return { lat, lon, rayon };
}

export function lireCarburant(q: URLSearchParams): Carburant {
  const c = q.get("carburant") ?? "Gazole";
  if (!estCarburant(c)) throw new ErreurParam("carburant inconnu");
  return c;
}

export function lireZone(q: URLSearchParams): string {
  const z = q.get("zone") ?? "FR";
  if (z !== "FR" && !estDepartement(z)) throw new ErreurParam("zone inconnue (FR ou code de département)");
  return z;
}

export function lireMoment(q: URLSearchParams): Date {
  const m = q.get("moment");
  if (!m) return new Date();
  const d = new Date(m);
  if (Number.isNaN(d.getTime())) throw new ErreurParam("moment invalide (ISO 8601)");
  return d;
}

/** Exécute une route : 400 pour un paramètre invalide, 503 si la base ne répond pas. */
export async function repondre(nom: string, f: () => Promise<unknown>) {
  try {
    const v = await f();
    if (v === null) return erreur("introuvable", 404);
    return NextResponse.json(v, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (e) {
    if (e instanceof ErreurParam) return erreur(e.message);
    console.error(nom, e);
    return erreur("données indisponibles", 503);
  }
}
