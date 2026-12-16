import { PostgresStore } from "@mastra/pg";
import { Memory } from "@mastra/memory";
import { env } from "./config";

// Stockage Mastra (mémoire des conversations, instantanés des workflows suspendus) dans le schéma mastra.
let s: PostgresStore | undefined;
export const stockage = () =>
  (s ??= new PostgresStore({ id: "plein-carbu", connectionString: env("DATABASE_URL_MASTRA"), schemaName: "mastra", max: 4 }));

/** Mémoire d'une conversation : les 20 derniers messages du fil, rattachés à l'utilisateur (identifiant interne). */
export const memoire = () => new Memory({ storage: stockage(), options: { lastMessages: 20 } });
