import { describe, expect, it } from "vitest";
import { classe, estCarburant, estDepartement, euros, moyenne, prixPlausible, quintiles } from "@/lib/prix";

describe("validation des paramètres", () => {
  it("accepte les carburants connus seulement", () => {
    expect(estCarburant("Gazole")).toBe(true);
    expect(estCarburant("gazole")).toBe(false);
    expect(estCarburant("Gazole'; drop table")).toBe(false);
  });
  it("accepte les codes de département valides", () => {
    for (const c of ["01", "2A", "2B", "75", "95", "971", "976"]) expect(estDepartement(c)).toBe(true);
    for (const c of ["00", "96", "20", "977", "7", "75 ", ""]) expect(estDepartement(c)).toBe(false);
  });
});

describe("règles de prix", () => {
  it("INV-3 : garde les prix entre 0,3 et 4 €", () => {
    expect(prixPlausible(1.789)).toBe(true);
    expect(prixPlausible(0.29)).toBe(false);
    expect(prixPlausible(4.01)).toBe(false);
    expect(prixPlausible(Number.NaN)).toBe(false);
  });
  it("calcule la moyenne, ou null sans données", () => {
    expect(moyenne([1, 2, 3])).toBe(2);
    expect(moyenne([])).toBeNull();
  });
  it("découpe en 5 classes d'effectifs égaux", () => {
    const p = Array.from({ length: 100 }, (_, i) => 1.5 + i / 100);
    const s = quintiles(p);
    expect(s).toHaveLength(4);
    const n = [0, 0, 0, 0, 0];
    p.forEach((x) => n[classe(x, s)]++);
    expect(n).toEqual([20, 20, 20, 20, 20]);
  });
  it("formate en euros à la française", () => {
    expect(euros(1.8)).toBe("1,800 €");
    expect(euros(null)).toBe("—");
  });
});
