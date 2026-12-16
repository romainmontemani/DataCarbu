import { describe, expect, it } from "vitest";
import { anomaliesCollecte, anomaliesRegion, avecReprise, coutUsd, ErreurPassagere, nombresDecimaux, plafondAtteint, quotaModele, tauxNationaux, verifierNombres } from "../src/mastra/regles";

describe("coutUsd", () => {
  it("au tarif payant : 0,15 $ et 0,60 $ par million de jetons", () => {
    expect(coutUsd({ inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBe(0.75);
    expect(coutUsd(undefined)).toBe(0);
  });
});

describe("vérification des nombres", () => {
  const outils = [{ meilleure: { prix: 1.827, distance_km: 9.48 }, moyenne_zone: 1.985 }];
  it("lit les nombres au format français", () => expect(nombresDecimaux("1,968 € à 2,5 km")).toEqual([1.968, 2.5]));
  it("accepte les nombres des outils et leurs différences", () => {
    expect(verifierNombres("Station à 9,48 km : 1,827 € (moyenne 1,985 €), soit 0,158 € de moins.", outils).ok).toBe(true);
    expect(verifierNombres("Soit 15,8 centimes de moins.", outils).ok).toBe(true);
  });
  it("signale un prix inventé", () => {
    const v = verifierNombres("La station est à 1,799 €.", outils);
    expect(v.ok).toBe(false);
    expect(v.introuvables).toEqual([1.799]);
  });
});

describe("anomaliesCollecte", () => {
  const maintenant = new Date("2027-01-04T10:00:00");
  const sain = { dernier_prix: "2027-01-04T09:50", temps_reel: { fin: "2027-01-04T09:55:00", statut: "OK" },
    quotidien: { fin: "2027-01-04T07:05:00", statut: "OK" }, passages_ok_1h: 6 };
  it("aucune anomalie quand tout tourne", () => expect(anomaliesCollecte(sain, maintenant)).toEqual([]));
  it("flux arrêté depuis 2 h : critique", () => {
    const a = anomaliesCollecte({ ...sain, temps_reel: { fin: "2027-01-04T08:00:00", statut: "OK" }, passages_ok_1h: 0 }, maintenant);
    expect(a.map((x) => x.code)).toEqual(["flux_arrete", "passages_insuffisants"]);
    expect(a[0].gravite).toBe("critique");
  });
  it("fichier annuel absent depuis plus de 26 h", () => {
    const a = anomaliesCollecte({ ...sain, quotidien: { fin: "2027-01-03T06:00:00", statut: "OK" } }, maintenant);
    expect(a.map((x) => x.code)).toEqual(["fichier_annuel_absent"]);
  });
});

describe("anomaliesRegion", () => {
  const base = { region: "11", nom: "Île-de-France", carburant: "Gazole", stations: 700, prix_moyen: 2, ecart_national: 0.01, part_prix_anciens: 0.05, part_ruptures: 0.02 };
  it("rien à signaler sous les seuils", () => expect(anomaliesRegion([base]).anomalies).toEqual([]));
  it("écart de prix, prix anciens et ruptures au-delà des seuils", () => {
    const r = anomaliesRegion([{ ...base, ecart_national: 0.062, part_prix_anciens: 0.4, part_ruptures: 0.12 }]);
    expect(r.anomalies).toEqual([
      "Gazole : +6,2 centimes par rapport à la moyenne nationale",
      "Gazole : 40 % des prix ont plus de 7 jours (France : 0 %)",
      "Gazole : 12 % des stations en rupture (France : 0 %)",
    ]);
  });
  it("une rupture répandue dans tout le pays n'est pas une anomalie régionale", () => {
    const lignes = tauxNationaux([
      { ...base, carburant: "GPLc", stations: 100, part_ruptures: 0.3 },
      { ...base, region: "84", nom: "Auvergne-Rhône-Alpes", carburant: "GPLc", stations: 100, part_ruptures: 0.25 },
      { ...base, region: "93", nom: "PACA", carburant: "GPLc", stations: 100, part_ruptures: 0.8 },
    ]);
    expect(lignes[0].ruptures_nationales).toBeCloseTo(0.45);
    expect(anomaliesRegion([lignes[0]]).anomalies).toEqual([]);
    expect(anomaliesRegion([lignes[2]]).anomalies).toEqual(["GPLc : 80 % des stations en rupture (France : 45 %)"]);
  });
  it("ignore un carburant vendu par moins de 5 stations", () => {
    expect(anomaliesRegion([{ ...base, stations: 3, ecart_national: 0.3 }]).anomalies).toEqual([]);
  });
});

describe("quotaModele", () => {
  it("reconnaît le quota de Groq, même enveloppé, et lit le délai", () => {
    const groq = { message: "Rate limit reached for model on requests per day (RPD): Limit 100, Used 100. Please try again in 14m24.5s.", statusCode: 429 };
    expect(quotaModele(groq)).toEqual({ attente: "14 min 24 s" });
    expect(quotaModele(new Error("échec", { cause: groq }))).toEqual({ attente: "14 min 24 s" });
    expect(quotaModele({ statusCode: 429 })).toEqual({ attente: null });
  });
  it("ignore les autres erreurs", () => {
    expect(quotaModele(new Error("connexion refusée"))).toBeNull();
    expect(quotaModele(undefined)).toBeNull();
  });
});

describe("plafondAtteint (questions du jour)", () => {
  it("0 ou valeur invalide : sans limite", () => {
    expect(plafondAtteint(10_000, 0)).toBe(false);
    expect(plafondAtteint(10_000, Number.NaN)).toBe(false);
  });
  it("plafond positif : atteint à partir du plafond", () => {
    expect(plafondAtteint(199, 200)).toBe(false);
    expect(plafondAtteint(200, 200)).toBe(true);
  });
});

describe("nouvelle tentative sur une source passagèrement indisponible", () => {
  it("relance une erreur passagère et rend le résultat du second essai", async () => {
    let n = 0;
    const r = await avecReprise(async () => { n++; if (n === 1) throw new ErreurPassagere("503"); return "ok"; }, 2, 0);
    expect([r, n]).toEqual(["ok", 2]);
  });
  it("ne relance pas une erreur définitive (400) et s'arrête après le dernier essai", async () => {
    let n = 0;
    await expect(avecReprise(async () => { n++; throw new Error("400"); }, 2, 0)).rejects.toThrow("400");
    expect(n).toBe(1);
    let m = 0;
    await expect(avecReprise(async () => { m++; throw new ErreurPassagere("503"); }, 2, 0)).rejects.toThrow("503");
    expect(m).toBe(2);
  });
});
