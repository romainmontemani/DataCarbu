-- 002 : droits de lecture, APRÈS la restauration des tables (propriétaire : datacarbu_chargeur).
-- psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -f etl/migrations/002_droits_lecture.sql
GRANT SELECT ON ALL TABLES IN SCHEMA public TO datacarbu_lecture;
ALTER DEFAULT PRIVILEGES FOR ROLE datacarbu_chargeur IN SCHEMA public GRANT SELECT ON TABLES TO datacarbu_lecture;
-- Le rôle de lecture ne peut rien écrire, même par erreur
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM datacarbu_lecture;
