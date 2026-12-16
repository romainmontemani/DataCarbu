import pg from "pg";
import { env } from "./config";

// Connexion au schéma mastra (rôle datacarbu_mastra) : journaux, actions à valider, alertes, rapports.
// Les données carburant ne sont jamais lues ici : les outils passent par l'API de la plateforme.
let p: pg.Pool | undefined;
export const base = () =>
  (p ??= new pg.Pool({ connectionString: env("DATABASE_URL_MASTRA"), max: 4, statement_timeout: 15_000 }));
