# ADR-002 — Plateforme de déploiement : Coolify

**Statut :** proposée · **Date :** 15/12/2026 · **Cadre imposé :** un VPS avec une plateforme auto-hébergée, Coolify **ou** Dokploy.

## Contexte

- Il faut déployer sur **un seul serveur** quatre éléments :
  - l'application Next.js (avec Mastra et Better Auth) ;
  - les tâches Python (chargement, prévisions) ;
  - PostgreSQL ;
  - le proxy HTTPS.
- L'équipe est petite et n'a pas d'administrateur système. La plateforme doit donc gérer :
  - le déploiement depuis GitHub ;
  - les certificats HTTPS ;
  - les variables secrètes ;
  - les sauvegardes de la base.

## Options étudiées

| Critère | **Coolify** (4.7.x en novembre 2026) | **Dokploy** (0.31.x en novembre 2026) |
|---|---|---|
| Maturité | Projet le plus ancien et le plus suivi (≈ 66 000 étoiles GitHub) | Plus récent (≈ 38 000 étoiles), encore en version 0.x |
| Licence | Open source ; pas de fonctions payantes dans la version auto-hébergée | Cœur Apache 2.0 ; SSO, SCIM, journaux d'audit et rôles personnalisés sous licence propriétaire payante |
| Sauvegardes de la base | `pg_dump` planifiés vers S3, restauration depuis le tableau de bord, documentées | Sauvegardes vers S3, avec chiffrement possible, dans le cœur open source |
| Proxy HTTPS | Traefik ou Caddy, au choix ; certificats automatiques | Traefik |
| Plusieurs serveurs | Par SSH ; Docker Swarm marqué expérimental et appelé à disparaître | Mode cluster Docker Swarm intégré : son principal avantage |
| Mémoire au repos (mesures de tiers) | ≈ 0,5 à 0,7 Go (une mesure), 1,2 Go (une autre) | ≈ 0,35 à 0,45 Go (une mesure), 0,8 Go (une autre) |
| Configuration minimale | 2 cœurs, 2 Go, 10 Go de disque (documentation officielle) | Comparable |

## Décision

**Coolify**, avec son proxy **Traefik** (le réglage par défaut, le mieux documenté).

**Pourquoi :**
1. **Un seul serveur.** Le seul vrai avantage de Dokploy, le mode cluster sur plusieurs serveurs, ne nous sert pas.
2. **Sauvegarde et restauration de PostgreSQL documentées et intégrées** (ADR-001). C'est le point le plus critique pour nous : aucune base managée et un seul serveur.
3. **Aucune fonction payante à prévoir.** Chez Dokploy, la connexion unique (SSO) et les journaux d'audit sont payants. Ils pourraient devenir nécessaires si DataCarbu grandit.
4. **Maturité et communauté plus grandes**, ce qui compte pour une équipe sans administrateur système.

**Ce que nous acceptons :** Coolify consomme un peu plus de mémoire (de 0,2 à 0,4 Go de plus selon les mesures publiées). C'est négligeable sur 8 Go (ADR-003).

## Conséquences

**Configuration de Coolify :**
- l'application Next.js et le conteneur des tâches Python sont déployés depuis le dépôt GitHub (ADR-010), chacun avec son propre sous-dossier ;
- PostgreSQL est une ressource Coolify (ADR-001) ;
- les secrets sont stockés dans les variables d'environnement de Coolify, jamais dans GitHub.

**Sécurité, trois points à ne pas oublier :**
1. À l'installation, Coolify ouvre les ports 8000, 6001 et 6002 pour son tableau de bord. **Ils doivent être fermés** dès que le tableau de bord est servi sur son propre sous-domaine en HTTPS.
2. La documentation de Coolify prévient que **Docker contourne le pare-feu local UFW**. Le filtrage des ports doit donc se faire au **pare-feu réseau de l'hébergeur**, en amont du serveur. Seuls 22, 80 (pour l'émission des certificats) et 443 restent ouverts.
3. Le tableau de bord de Coolify donne tous les pouvoirs sur le serveur. Il faut un mot de passe fort, la double authentification et un nombre limité de comptes.

**Ce qui change dans l'architecture :**
- Caddy, géré séparément, disparaît : le proxy est celui de Coolify ;
- l'authentification par `basic_auth` au proxy est remplacée par celle de l'application (ADR-009).

**Si l'on doit un jour passer à plusieurs serveurs :** la question Coolify ou Dokploy sera à rouvrir. Les applications restent des images Docker standard, et la base se sauvegarde en `pg_dump` standard : la migration reste possible.

**Sources (consultées le 15/12/2026) :**
- [Coolify — installation et configuration minimale](https://coolify.io/docs/get-started/installation)
- [Coolify — pare-feu](https://coolify.io/docs/knowledge-base/server/firewall)
- [Coolify — sauvegardes](https://coolify.io/docs/databases/backups)
- [Dokploy — dépôt GitHub](https://github.com/dokploy/dokploy)
- [Dokploy — changement de licence](https://dokploy.com/blog/we-are-updating-dokploys-open-source-license)
- [Dokploy — fonctions Enterprise](https://docs.dokploy.com/docs/core/enterprise)
- Comparatifs de tiers, datés de 2026, dont les chiffres divergent : [bootstrap.build](https://bootstrap.build/articles/coolify-vs-dokploy/), [massivegrid.com](https://massivegrid.com/blog/dokploy-vs-coolify-vs-caprover/), [contabo.com](https://contabo.com/blog/blog-coolify-vs-dokploy-comparison/)
