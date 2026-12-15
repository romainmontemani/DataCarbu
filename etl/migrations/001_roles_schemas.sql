-- 001 : rôles et schémas (ADR-001). À lancer en superutilisateur (postgres), AVANT la restauration des données.
-- Idempotent. Les mots de passe sont passés en variables psql, jamais écrits dans ce fichier :
--   psql "$URL_ADMIN" -v ON_ERROR_STOP=1 \
--     -v mdp_chargeur="$MDP_CHARGEUR" -v mdp_lecture="$MDP_LECTURE" \
--     -v mdp_auth="$MDP_AUTH" -v mdp_mastra="$MDP_MASTRA" -f etl/migrations/001_roles_schemas.sql

SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', r, p)
FROM (VALUES ('datacarbu_chargeur', :'mdp_chargeur'), ('datacarbu_lecture', :'mdp_lecture'),
             ('datacarbu_auth', :'mdp_auth'), ('datacarbu_mastra', :'mdp_mastra')) AS v(r, p)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v.r) \gexec

-- Mot de passe mis à jour si le rôle existait déjà (rotation)
SELECT format('ALTER ROLE %I PASSWORD %L', r, p)
FROM (VALUES ('datacarbu_chargeur', :'mdp_chargeur'), ('datacarbu_lecture', :'mdp_lecture'),
             ('datacarbu_auth', :'mdp_auth'), ('datacarbu_mastra', :'mdp_mastra')) AS v(r, p) \gexec

-- Personne ne crée d'objets dans public, sauf le chargeur
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO datacarbu_chargeur;
GRANT USAGE ON SCHEMA public TO datacarbu_lecture;

CREATE SCHEMA IF NOT EXISTS auth   AUTHORIZATION datacarbu_auth;
CREATE SCHEMA IF NOT EXISTS mastra AUTHORIZATION datacarbu_mastra;
REVOKE ALL ON SCHEMA auth, mastra FROM PUBLIC;

-- Chaque rôle applicatif voit son schéma en premier
ALTER ROLE datacarbu_auth   SET search_path = auth;
ALTER ROLE datacarbu_mastra SET search_path = mastra;
