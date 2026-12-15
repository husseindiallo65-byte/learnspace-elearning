-- Rôle PostgreSQL à moindre privilège pour l'application (NON appliqué automatiquement).
-- À exécuter par un superutilisateur, après avoir remplacé le mot de passe. Puis mettre DB_USER/DB_PASSWORD dans .env.
-- Les migrations (CREATE/ALTER TABLE) doivent être lancées avec un rôle propriétaire distinct (ex. postgres) :
--   exécuter une fois les migrations avec ce rôle, puis faire tourner l'API avec learnspace_app.
CREATE ROLE learnspace_app LOGIN PASSWORD 'REMPLACER-PAR-UN-MOT-DE-PASSE-LONG-ET-ALEATOIRE'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
REVOKE ALL ON DATABASE learnspace FROM PUBLIC;       -- adapter le nom de la base (DB_NAME)
GRANT CONNECT ON DATABASE learnspace TO learnspace_app;
GRANT USAGE ON SCHEMA public TO learnspace_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO learnspace_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO learnspace_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO learnspace_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO learnspace_app;
-- Note : l'API exécute les migrations au démarrage (CREATE TABLE IF NOT EXISTS / ALTER). Avec ce rôle, elles échoueront
-- si une table doit être créée : lancer d'abord une fois l'API avec le rôle propriétaire après chaque mise à jour.
