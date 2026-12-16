// Écrans et API réservés à l'équipe (ADR-012) : tout le reste du site est public.
// Coûts et traces des agents, lancement des workflows, validation humaine des actions proposées.
export const PROTEGES = ["/agents", "/actions", "/api/v1/agents", "/api/v1/actions"] as const;

export const estProtege = (chemin: string) =>
  PROTEGES.some((p) => chemin === p || chemin.startsWith(`${p}/`));
