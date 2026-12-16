import { describe, expect, it } from "vitest";
import { ErreurParam, lireCarburant, lireMoment, lirePosition, lireZone, repondre } from "../lib/api";

const q = (s: string) => new URLSearchParams(s);

describe("validation des paramètres d'API", () => {
  it("position et rayon (10 km par défaut, 50 au plus)", () => {
    expect(lirePosition(q("lat=45.76&lon=4.83"))).toEqual({ lat: 45.76, lon: 4.83, rayon: 10 });
    expect(() => lirePosition(q("lat=45.76"))).toThrow(ErreurParam);
    expect(() => lirePosition(q("lat=95&lon=4"))).toThrow(ErreurParam);
    expect(() => lirePosition(q("lat=45&lon=4&rayon=51"))).toThrow(ErreurParam);
    expect(() => lirePosition(q("lat=45&lon=4&rayon=0"))).toThrow(ErreurParam);
  });
  it("carburant, zone, moment", () => {
    expect(lireCarburant(q(""))).toBe("Gazole");
    expect(() => lireCarburant(q("carburant=Kérosène"))).toThrow(ErreurParam);
    expect(lireZone(q(""))).toBe("FR");
    expect(lireZone(q("zone=2A"))).toBe("2A");
    expect(() => lireZone(q("zone=Lyon"))).toThrow(ErreurParam);
    expect(lireMoment(q("moment=2026-12-20T03:00")).getDate()).toBe(20);
    expect(() => lireMoment(q("moment=demain"))).toThrow(ErreurParam);
  });
  it("réponses : 400, 404, 503 au format {erreur}", async () => {
    expect((await repondre("t", async () => { throw new ErreurParam("x"); })).status).toBe(400);
    expect((await repondre("t", async () => null)).status).toBe(404);
    const r = await repondre("t", async () => { throw new Error("base"); });
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ erreur: "données indisponibles" });
  });
});
