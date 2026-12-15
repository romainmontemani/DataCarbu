-- =====================================================================
-- Migration de la base DataCarbu existante vers le schéma du chargement automatisé.
-- À lancer UNE fois, après une sauvegarde :
--     pg_dump -Fc "$DATABASE_URL" > sauvegarde_avant_migration.dump
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f etl/migration_schema_existant.sql
-- Tout se fait dans une transaction : en cas d'erreur, rien n'est modifié.
--
-- Ce que ça change :
--   1. les ruptures quittent prix_carburant pour une table rupture dédiée ;
--   2. les lignes de prix_carburant sans date_maj sont supprimées : ce ne sont pas des relevés
--      (dans les CSV d'origine, ces lignes portent toutes les mêmes valeurs de remplissage :
--      0.973 pour le GPLc, 0.774 pour l'E85, etc.) ;
--   3. date_maj entre dans la clé de prix_carburant, pour pouvoir stocker l'historique ;
--   4. les clés uniques nécessaires aux upserts sont ajoutées là où elles manquent.
-- =====================================================================
BEGIN;

-- 1. Table rupture + reprise des ruptures existantes
CREATE TABLE IF NOT EXISTS rupture (
    id_pdv          bigint    NOT NULL REFERENCES station (id_pdv) ON DELETE CASCADE,
    carburant_id    smallint  NOT NULL REFERENCES carburant (carburant_id),
    rupture_debut   timestamp NOT NULL,
    rupture_fin     timestamp,
    rupture_type    text      CHECK (rupture_type IN ('temporaire', 'definitive')),
    PRIMARY KEY (id_pdv, carburant_id, rupture_debut)
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'prix_carburant' AND column_name = 'rupture_debut') THEN
        INSERT INTO rupture (id_pdv, carburant_id, rupture_debut, rupture_fin, rupture_type)
        SELECT DISTINCT ON (id_pdv, carburant_id, rupture_debut::timestamp)
               id_pdv::bigint, carburant_id::smallint, rupture_debut::timestamp,
               NULLIF(rupture_fin::text, '')::timestamp,
               NULLIF(lower(rupture_type::text), '')
        FROM prix_carburant
        WHERE rupture_debut IS NOT NULL AND rupture_debut::text <> ''
        ON CONFLICT DO NOTHING;

        ALTER TABLE prix_carburant
            DROP COLUMN rupture_debut,
            DROP COLUMN IF EXISTS rupture_fin,
            DROP COLUMN IF EXISTS rupture_type;
    END IF;
END $$;

-- 2. Lignes sans date de relevé
DELETE FROM prix_carburant WHERE date_maj IS NULL;

-- 3. Types et clé primaire de prix_carburant
ALTER TABLE prix_carburant
    ALTER COLUMN date_maj TYPE timestamp USING date_maj::timestamp,
    ALTER COLUMN date_maj SET NOT NULL,
    ALTER COLUMN prix TYPE numeric(6,3) USING prix::numeric;

DO $$
DECLARE pk text;
BEGIN
    SELECT conname INTO pk FROM pg_constraint
    WHERE conrelid = 'prix_carburant'::regclass AND contype = 'p';
    IF pk IS NOT NULL THEN
        EXECUTE format('ALTER TABLE prix_carburant DROP CONSTRAINT %I', pk);
    END IF;
    ALTER TABLE prix_carburant ADD PRIMARY KEY (id_pdv, carburant_id, date_maj);
END $$;
CREATE INDEX IF NOT EXISTS ix_prix_date ON prix_carburant (date_maj);

-- 3 bis. Une station dont la commune est introuvable dans le référentiel (commune fusionnée, CP inconnu)
--         est gardée avec id_commune vide ; son CP et sa ville d'origine restent dans cp_source / ville_source.
ALTER TABLE station ALTER COLUMN id_commune DROP NOT NULL;

-- 4. Clés uniques manquantes (sans effet si elles existent déjà)
CREATE UNIQUE INDEX IF NOT EXISTS ux_station_pdv            ON station (id_pdv);
CREATE UNIQUE INDEX IF NOT EXISTS ux_carburant_id           ON carburant (carburant_id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_service_libelle        ON service (libelle);
CREATE UNIQUE INDEX IF NOT EXISTS ux_proposer_service       ON proposer_service (id_pdv, id_service);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'fermeture' AND column_name = 'fermeture_debut'
                 AND data_type NOT LIKE 'timestamp%') THEN
        ALTER TABLE fermeture
            ALTER COLUMN fermeture_debut TYPE timestamp USING NULLIF(fermeture_debut::text, '')::timestamp,
            ALTER COLUMN fermeture_fin   TYPE timestamp USING NULLIF(fermeture_fin::text, '')::timestamp;
    END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS ux_fermeture ON fermeture (id_pdv, fermeture_debut);

COMMIT;

-- Ensuite : psql "$DATABASE_URL" -f etl/schema.sql   (ajoute station.date_source, chargement_log, etc.)
