import { describe, expect, it } from "vitest";
import { distanceKm, estPosition, ouverture, simulerEconomies } from "@/lib/geo";

const H = "Lundi 07.00-19.30 ; Mardi 07.00-12.00/14.00-19.00 ; Mercredi 07.00-19.30 ; Jeudi ; "
  + "Vendredi 07.00-19.30 ; Samedi 00.00-00.00 ; Dimanche fermé";
// 04/01/2027 est un lundi
const le = (jour: number, h: number, m = 0) => new Date(2027, 0, 3 + jour, h, m);

describe("distanceKm", () => {
  it("Paris – Lyon ≈ 392 km", () => {
    expect(distanceKm(48.8566, 2.3522, 45.764, 4.8357)).toBeCloseTo(392, -1);
  });
  it("même point = 0", () => expect(distanceKm(45, 5, 45, 5)).toBe(0));
});

describe("estPosition", () => {
  it("accepte la France et refuse l'absurde", () => {
    expect(estPosition(45.76, 4.83)).toBe(true);
    expect(estPosition(-21.1, 55.5)).toBe(true);      // La Réunion
    expect(estPosition(95, 4)).toBe(false);
    expect(estPosition(Number.NaN, 4)).toBe(false);
  });
});

describe("ouverture", () => {
  it("plage simple", () => {
    expect(ouverture(H, false, le(1, 8))).toBe("ouverte");
    expect(ouverture(H, false, le(1, 19, 30))).toBe("fermee");   // fin exclue
    expect(ouverture(H, false, le(1, 6, 59))).toBe("fermee");
  });
  it("deux plages avec pause de midi", () => {
    expect(ouverture(H, false, le(2, 13))).toBe("fermee");
    expect(ouverture(H, false, le(2, 15))).toBe("ouverte");
  });
  it("jour fermé, jour non renseigné, 24 h sur 24", () => {
    expect(ouverture(H, false, le(0, 10))).toBe("fermee");      // dimanche
    expect(ouverture(H, false, le(4, 10))).toBe("inconnu");     // jeudi sans horaire
    expect(ouverture(H, false, le(6, 3))).toBe("ouverte");      // samedi 00.00-00.00
  });
  it("un automate 24/24 est toujours ouvert ; sans horaires : inconnu", () => {
    expect(ouverture(H, true, le(0, 3))).toBe("ouverte");
    expect(ouverture(null, false, le(1, 10))).toBe("inconnu");
  });
});

describe("simulerEconomies", () => {
  it("10 véhicules, 3 000 km/mois, 7 L/100, 5 centimes d'écart", () => {
    const s = simulerEconomies({ vehicules: 10, km_par_mois: 3000, conso_l_100: 7, prix_reference: 1.85, prix_choisi: 1.8 });
    expect(s.litres_par_mois).toBe(2100);
    expect(s.economie_par_litre).toBe(0.05);
    expect(s.economie_mensuelle).toBe(105);
    expect(s.economie_annuelle).toBe(1260);
  });
  it("un prix choisi plus cher donne une économie négative", () => {
    const s = simulerEconomies({ vehicules: 1, km_par_mois: 1000, conso_l_100: 6, prix_reference: 1.8, prix_choisi: 1.9 });
    expect(s.economie_mensuelle).toBe(-6);
  });
});
