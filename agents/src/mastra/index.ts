import { Mastra } from "@mastra/core";
import { SimpleAuth } from "@mastra/core/server";
import { MCPServer } from "@mastra/mcp";
import { AGENTS } from "./agents";
import { env } from "./config";
import { routes } from "./routes";
import { stockage } from "./stockage";
import { outilsLecture } from "./tools";
import { rapportHebdomadaire } from "./workflows/rapport-hebdomadaire";
import { surveillanceCollecte } from "./workflows/surveillance-collecte";

// Serveur Mastra de Plein Carbu (ADR-011). Joignable seulement depuis le réseau interne de Coolify :
// pas de domaine, pas de port publié, et chaque requête doit présenter la clé AGENTS_CLE.
// Studio n'est jamais construit en production (« mastra build » sans --studio).

/** Bonus : les outils en lecture seule exposés en MCP (/api/mcp/plein_carbu/…), pour les autres assistants de l'entreprise. */
const mcpPleinCarbu = new MCPServer({
  id: "plein_carbu",
  name: "Plein Carbu — prix des carburants",
  version: "1.0.0",
  description: "Prix officiels des carburants en France : stations proches, moins chère, prévisions, historique. Lecture seule.",
  tools: outilsLecture,
});

export const mastra = new Mastra({
  agents: AGENTS,
  workflows: { surveillanceCollecte, rapportHebdomadaire },
  mcpServers: { plein_carbu: mcpPleinCarbu },
  storage: stockage(),
  server: {
    host: process.env.HOST ?? "0.0.0.0",
    port: Number(process.env.PORT ?? 4111),
    auth: new SimpleAuth({ tokens: { [env("AGENTS_CLE")]: { id: "plateforme", role: "service" } } }),
    apiRoutes: routes,
  },
});
