-- Comparaison avec la base locale d'origine (valeurs relevées le 15/12/2026).
-- Toutes les lignes doivent afficher « conforme ». Après de nouveaux chargements, les comptes
-- de prix ne peuvent qu'augmenter : relancer ce fichier sur la base locale pour avoir les valeurs du jour.
WITH attendu(t, n) AS (VALUES
  ('region', 18), ('departement', 101), ('commune', 37502), ('carburant', 6), ('service', 27),
  ('station', 15031), ('proposer_service', 95143), ('prix_carburant', 10503353),
  ('rupture', 309073), ('fermeture', 2462), ('chargement_log', 4), ('prevision_prix', 1110)),
reel AS (
  SELECT 'region' t, count(*) n FROM region UNION ALL SELECT 'departement', count(*) FROM departement
  UNION ALL SELECT 'commune', count(*) FROM commune UNION ALL SELECT 'carburant', count(*) FROM carburant
  UNION ALL SELECT 'service', count(*) FROM service UNION ALL SELECT 'station', count(*) FROM station
  UNION ALL SELECT 'proposer_service', count(*) FROM proposer_service
  UNION ALL SELECT 'prix_carburant', count(*) FROM prix_carburant UNION ALL SELECT 'rupture', count(*) FROM rupture
  UNION ALL SELECT 'fermeture', count(*) FROM fermeture UNION ALL SELECT 'chargement_log', count(*) FROM chargement_log
  UNION ALL SELECT 'prevision_prix', count(*) FROM prevision_prix)
SELECT a.t AS table_, a.n AS attendu, r.n AS trouve,
       CASE WHEN r.n >= a.n THEN 'conforme' ELSE 'MANQUANT' END AS etat
FROM attendu a JOIN reel r USING (t) ORDER BY a.t;

SELECT max(date_maj) AS dernier_prix, sum(prix) AS somme_prix,
       CASE WHEN sum(prix) >= 17928652.200 THEN 'conforme' ELSE 'MANQUANT' END AS etat
FROM prix_carburant;
