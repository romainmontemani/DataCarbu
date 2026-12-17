# ADR-013 — Déploiement provisoire : une seule application, nom DuckDNS

**Statut :** acceptée (décision du porteur du projet, 16/12/2026) · **Écart provisoire à :** [ADR-004](ADR-004-nom-de-domaine.md) (nom de domaine) et [ADR-010](ADR-010-depots-github.md) (circuit `dev` → `test` → `prod`)

## Contexte

- La cible reste celle d'ADR-004 et d'ADR-010 : `plein-carbu.fr` en production (branche `prod`) et `staging.plein-carbu.fr` en préproduction (branche `test`).
- Au 16/12/2026, `plein-carbu.fr` n'est pas encore acheté, et l'équipe compte une seule personne : la règle « 1 approbation par un autre membre » sur `test` et `prod` ne peut pas être remplie.
- Le site devait être en ligne, en HTTPS, pour la recette et le rendu.

## Décision

| Sujet | Cible (ADR-004, ADR-010) | En place depuis le 16/12/2026 |
|---|---|---|
| Applications Coolify | Staging (branche `test`) et production (branche `prod`) | **Une seule application, qui suit `dev`** (« Auto Deploy ») |
| Nom du site | `plein-carbu.fr` | **Sous-domaine gratuit DuckDNS**, certificat Let's Encrypt, redirection HTTP → HTTPS ; l'adresse est transmise avec le rendu, jamais écrite dans le dépôt |
| Tableau de bord Coolify | `admin.plein-carbu.fr`, 2FA | Sous-domaine DuckDNS en HTTPS, **2FA activée** |
| Ports ouverts | 22, 80, 443 | 22, 80, 443 : `deploiement/serveur/pare_feu_docker.sh` ferme 8000, 6001, 6002, 8080 et 5432 |
| Fusion dans `dev` | PR, tests et gitleaks au vert | PR, **contrôles `web`, `agents`, `python` et `gitleaks` obligatoires** (règle `protection-dev`), 0 approbation |
| Branches `test` et `prod` | Promotion par PR, 1 approbation | Protégées, **pas encore utilisées** |

Conséquences pour le travail quotidien (CLAUDE.md) : toute PR fusionnée dans `dev` part en production. La vérification
« en staging » de la définition de « terminé » se fait donc sur le site en ligne, juste après le déploiement.

## Conséquences

- **Simple et gratuit**, déjà en HTTPS : la recette de sécurité a été faite sur cette configuration (rapport de recette, S1 et S2 corrigées).
- **Pas de préproduction** : une erreur qui passe les tests arrive directement en ligne. Garde-fous : contrôles obligatoires,
  tests relancés dans chaque Dockerfile (une construction rouge laisse l'ancienne version en ligne), PR petites.
- Les branches `test` et `prod` ne reflètent pas la production (anomalie A8 du rapport de recette).

## Retour à la cible

1. Acheter `plein-carbu.fr` (runbook, étapes 1 à 3) ; zone DNS de `deploiement/dns/`.
2. Créer l'application staging sur `test`, passer l'application actuelle sur `prod`, avec leurs domaines.
3. Promouvoir `dev` → `test` → `prod` par PR ; garder 1 approbation sur `test` et `prod` dès qu'un deuxième membre rejoint l'équipe.
4. Mettre à jour `BETTER_AUTH_URL` dans Coolify (adresse exacte du site, en HTTPS) et redéployer.
