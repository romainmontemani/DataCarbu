/** Visiteur sans compte (site public, ADR-012) : identifiant aléatoire gardé dans un cookie, propre à son
 *  navigateur. Sa mémoire de discussion reste séparée de celle des autres visiteurs. */
export const COOKIE_VISITEUR = "pc_visiteur";
const FORMAT_VISITEUR = /^v-[0-9a-f]{32}$/;

export function visiteur(cookie: string | undefined): { id: string; nouveau: boolean } {
  if (cookie && FORMAT_VISITEUR.test(cookie)) return { id: cookie, nouveau: false };
  return { id: `v-${crypto.randomUUID().replaceAll("-", "")}`, nouveau: true };
}
