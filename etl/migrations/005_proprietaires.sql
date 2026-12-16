-- 005 : propriétaires des objets, après une restauration faite par un autre rôle (ex. export.sql importé
-- par postgres dans Coolify). À lancer en superutilisateur, après 001 et AVANT 002, 003 et 004.
-- Idempotent : ne touche que les objets dont le propriétaire n'est pas le bon.
--   public → datacarbu_chargeur (seul à écrire les données carburant, règle 3 du CLAUDE.md)
--   auth   → datacarbu_auth      mastra → datacarbu_mastra
-- Les séquences liées à une colonne (identité, serial) suivent leur table et ne sont pas modifiées seules.
--   psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -f etl/migrations/005_proprietaires.sql

ALTER SCHEMA auth   OWNER TO datacarbu_auth;
ALTER SCHEMA mastra OWNER TO datacarbu_mastra;

DO $$
DECLARE
    o record;
BEGIN
    FOR o IN
        SELECT n.nspname AS schema, c.relname AS nom, c.relkind, pg_get_userbyid(c.relowner) AS actuel,
               CASE n.nspname WHEN 'public' THEN 'datacarbu_chargeur'
                              WHEN 'auth'   THEN 'datacarbu_auth'
                              ELSE 'datacarbu_mastra' END AS proprietaire
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('public', 'auth', 'mastra')
          AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
          AND NOT (c.relkind = 'S' AND EXISTS (
                SELECT 1 FROM pg_depend d
                WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype IN ('a', 'i')))
    LOOP
        IF o.actuel <> o.proprietaire THEN
            EXECUTE format('ALTER %s %I.%I OWNER TO %I',
                           CASE o.relkind WHEN 'S' THEN 'SEQUENCE' WHEN 'v' THEN 'VIEW'
                                          WHEN 'm' THEN 'MATERIALIZED VIEW' WHEN 'f' THEN 'FOREIGN TABLE'
                                          ELSE 'TABLE' END,
                           o.schema, o.nom, o.proprietaire);
        END IF;
    END LOOP;
END $$;
