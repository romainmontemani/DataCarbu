import { describe, expect, it } from "vitest";
import { centimes, dateCourte, dateHeure, km, montant, zoneDeLieu, OUVERTURE, TENDANCE } from "../lib/affichage";

describe("affichage", () => {
  it("date au format de la charte, heure de Paris", () => {
    expect(dateCourte("2026-12-15T23:30:00Z")).toBe("16/12/2026");
    expect(dateHeure("2026-12-15T13:05:00Z")).toBe("15/12/2026 à 14:05");
    expect(dateCourte(null)).toBe("—");
    expect(dateCourte("pas une date")).toBe("—");
  });
  it("montants, distances et centimes à la française", () => {
    expect(montant(331.8).replace(/\s/g, " ")).toBe("331,80 €");
    expect(montant(1234.5).replace(/\s/g, " ")).toBe("1 234,50 €");
    expect(km(2.437)).toBe("2,4 km");
    expect(centimes(0.158)).toBe("15,8 cts");
    expect(montant(null)).toBe("—");
  });
  it("chaque état a un mot et un pictogramme (jamais la couleur seule)", () => {
    for (const e of [...Object.values(OUVERTURE), ...Object.values(TENDANCE)]) {
      expect(e.mot.length).toBeGreaterThan(2);
      expect(e.picto.length).toBeGreaterThan(0);
    }
  });
  it("zone de prévision : département reconnu sinon France", () => {
    expect(zoneDeLieu("69")).toBe("69");
    expect(zoneDeLieu("2A")).toBe("2A");
    expect(zoneDeLieu("971")).toBe("971");
    expect(zoneDeLieu("Rhône")).toBe("FR");
    expect(zoneDeLieu(null)).toBe("FR");
  });
});
