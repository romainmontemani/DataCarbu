/** Limitation du nombre de requêtes par adresse IP (recette de sécurité S3 et S6, OWASP A04 et LLM10).
 *  Fenêtre glissante gardée en mémoire : suffisant pour un seul conteneur web (MVP, un seul VPS).
 *  Réglable sans redéploiement du code : LIMITE_ASSISTANT_PAR_HEURE, LIMITE_API_PAR_MINUTE (0 = sans limite). */

export class Limiteur {
  private readonly appels = new Map<string, number[]>();

  constructor(private readonly max: number, private readonly fenetreMs: number) {}

  /** Compte un appel de `cle` ; refuse au-delà de `max` dans la fenêtre et donne le délai d'attente en secondes. */
  essayer(cle: string, maintenant = Date.now()): { ok: true } | { ok: false; attenteS: number } {
    if (!(this.max > 0)) return { ok: true };
    const debut = maintenant - this.fenetreMs;
    const recents = (this.appels.get(cle) ?? []).filter((t) => t > debut);
    if (recents.length >= this.max) {
      this.appels.set(cle, recents);
      return { ok: false, attenteS: Math.max(1, Math.ceil((recents[0] + this.fenetreMs - maintenant) / 1000)) };
    }
    recents.push(maintenant);
    this.appels.set(cle, recents);
    if (this.appels.size > 50_000) this.purger(debut);   // borne la mémoire face à un balayage d'adresses
    return { ok: true };
  }

  private purger(debut: number) {
    for (const [cle, l] of this.appels) if (!l.some((t) => t > debut)) this.appels.delete(cle);
  }
}

const entier = (v: string | undefined, defaut: number) => (v !== undefined && /^\d+$/.test(v) ? Number(v) : defaut);

/** Questions à l'assistant par adresse IP et par heure : maîtrise le coût et le quota du modèle. */
export const limiteAssistant = new Limiteur(entier(process.env.LIMITE_ASSISTANT_PAR_HEURE, 20), 60 * 60_000);
/** Requêtes à l'API publique /api/v1 par adresse IP et par minute. */
export const limiteApi = new Limiteur(entier(process.env.LIMITE_API_PAR_MINUTE, 120), 60_000);

/** Adresse du client vue par le proxy de Coolify (Traefik), qui AJOUTE l'adresse réelle à la fin de X-Forwarded-For :
 *  la dernière valeur est la seule fiable (les précédentes peuvent être écrites par le client). */
export function adresseClient(h: Headers): string {
  const xff = h.get("x-forwarded-for");
  const derniere = xff?.split(",").map((s) => s.trim()).filter(Boolean).at(-1);
  return derniere || h.get("x-real-ip") || "inconnue";
}
