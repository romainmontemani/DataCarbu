# ADR-004 — Bureau d'enregistrement du nom de domaine : OVHcloud, en `.fr`

**Statut :** acceptée (nom fixé : `plein-carbu.fr`) · **Date :** 15/12/2026 · **Pas encore acheté :** nom DuckDNS provisoire, voir [ADR-013](ADR-013-deploiement-provisoire.md)

## Contexte

Le site a besoin d'un nom de domaine pour trois usages :
- son adresse ;
- le certificat HTTPS, émis automatiquement par le proxy de Coolify ;
- la production à la racine (`plein-carbu.fr`, `www.` redirigé) et deux sous-domaines :
  - `staging.` pour la préproduction ;
  - `admin.` pour le tableau de bord de Coolify, réservé à l'équipe.

DataCarbu vise des gestionnaires de flotte français, et les prix concernent la France. Ce qui compte dans le temps, c'est **le prix de renouvellement**, pas celui de la première année.

## Options étudiées

| Bureau d'enregistrement | `.fr` 1re année | `.fr` renouvellement | Remarques |
|---|---|---|---|
| **OVHcloud** | 4,99 € HT | **7,79 € HT par an** (2,80 € HT avec un engagement d'au moins 24 mois, en promotion) | Même compte que le serveur (ADR-003) ; DNS inclus ; société française |
| Gandi | 7,20 € TTC | **28,78 € TTC** | Hausses de prix relevées depuis son rachat |
| Infomaniak | prix non trouvé | prix non trouvé | Société suisse ; non classé faute de prix officiel lisible |

Prix relevés par un comparateur, vérifiés par lui le 11/11/2026. À confirmer à la commande.

**Extension :**
- `.fr` : lisible pour un public français ; le registre est l'AFNIC, en France.
- `.com` : plus international, mais sans intérêt ici.

## Décision

**Un domaine en `.fr` chez OVHcloud.**

- **Nom :** `plein-carbu.fr`. Le nom demandé, `plein_carbu.fr`, est **impossible** : le tiret bas est interdit dans un nom de domaine et aucun certificat HTTPS ne peut être émis pour lui. `plein-carbu.fr` était libre à l'AFNIC le 15/12/2026.
- **Sécurité du domaine :** double authentification sur le compte OVHcloud, protection contre le transfert, DNSSEC, renouvellement automatique.
- **DNS :** chez OVHcloud.
  - Enregistrements A et AAAA de `@`, `www`, `staging` et `admin` vers le VPS ; CAA limitée à Let's Encrypt ; SPF, DMARC et DKIM « aucun envoi » contre l'usurpation (détail : `deploiement/dns/zone_plein-carbu.fr.md`).
  - Aucun enregistrement pour la base, ni `api.` (l'API est servie sous `/api/v1`).

## Conséquences

- Un seul fournisseur pour le serveur, le domaine et le stockage des sauvegardes : une seule facture, un seul compte à protéger.
- Ce compte OVHcloud devient critique : il faut activer la double authentification et prévoir **au moins deux membres de l'équipe** avec un accès, pour ne pas perdre le domaine si une personne part.
- Activer le **renouvellement automatique**. Un domaine expiré coupe le site et ses certificats.
- **Contrepartie assumée :** dépendre d'un seul fournisseur. Pour en changer, il suffit de transférer le domaine, ce qui se fait sans couper le site.

**Sources (consultées le 15/12/2026) :**
- [hackceleration.com — meilleur registrar de nom de domaine en 2026](https://hackceleration.com/fr/labs/meilleur/nom-de-domaine)
- [hackceleration.com — registrars français](https://hackceleration.com/fr/labs/francais/nom-de-domaine)
- [OVHcloud — noms de domaine .FR](https://www.ovhcloud.com/fr-ca/domains/tld/fr/)
- [Next.ink — noms de domaine en .fr, OVHcloud et Gandi](https://next.ink/195302/noms-de-domaine-en-fr-ovhcloud-domaine-tres-largement-gandi-en-chute-libre/)
