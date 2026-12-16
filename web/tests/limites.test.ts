import { describe, expect, it } from "vitest";
import { adresseClient, Limiteur } from "@/lib/limites";

describe("limitation des requêtes par adresse IP (recette S3, S6)", () => {
  it("accepte jusqu'au maximum, puis refuse avec le délai d'attente", () => {
    const l = new Limiteur(3, 60_000);
    expect([0, 1, 2].map((t) => l.essayer("ip", 1_000 + t).ok)).toEqual([true, true, true]);
    expect(l.essayer("ip", 1_010)).toEqual({ ok: false, attenteS: 60 });
  });
  it("chaque adresse a son propre compteur", () => {
    const l = new Limiteur(1, 60_000);
    expect(l.essayer("a", 0).ok).toBe(true);
    expect(l.essayer("b", 0).ok).toBe(true);
    expect(l.essayer("a", 1).ok).toBe(false);
  });
  it("la fenêtre glisse : un appel ancien ne compte plus", () => {
    const l = new Limiteur(1, 60_000);
    expect(l.essayer("ip", 0).ok).toBe(true);
    expect(l.essayer("ip", 60_001).ok).toBe(true);
  });
  it("0 = sans limite", () => {
    const l = new Limiteur(0, 60_000);
    expect(Array.from({ length: 500 }, () => l.essayer("ip").ok).every(Boolean)).toBe(true);
  });
  it("adresse réelle : la dernière de X-Forwarded-For (ajoutée par le proxy), pas celle écrite par le client", () => {
    expect(adresseClient(new Headers({ "x-forwarded-for": "10.1.2.3, 192.168.113.9" }))).toBe("192.168.113.9");
    expect(adresseClient(new Headers({ "x-real-ip": "192.168.113.7" }))).toBe("192.168.113.7");
    expect(adresseClient(new Headers())).toBe("inconnue");
  });
});
