# ADR-009 — Authentification : Better Auth, comptes dans PostgreSQL

**Statut :** proposée · **Date :** 15/12/2026

## Contexte

- Pour le pilote, il y a **un seul utilisateur**, mais d'autres gestionnaires viendront ensuite.
- La version 2 de l'architecture prévoyait un identifiant et un mot de passe au niveau du proxy (`basic_auth`). Ce n'est plus suffisant :
  - l'agent Mastra doit savoir **qui** lui parle, pour rattacher la mémoire de la conversation à la bonne personne (ADR-007) ;
  - le proxy est désormais celui de Coolify (ADR-002) ;
  - `basic_auth` ne permet ni de se déconnecter, ni d'avoir un compte par personne.
- **Le MVP n'a pas de service d'envoi d'e-mails.** Il n'y a donc ni lien de confirmation, ni « mot de passe oublié » par e-mail.

## Options étudiées

| Option | Pour | Contre |
|---|---|---|
| `basic_auth` au proxy | Rien à coder | Pas de compte par personne ni de déconnexion ; l'agent ne sait pas qui parle |
| Auth.js (NextAuth) | Historique, très répandu | La version 5 n'est toujours pas la version stable publiée sur npm (la dernière stable est la 4.24.15, de juillet 2026) ; adaptation nécessaire à Next.js 16 ; ses mainteneurs ont rejoint Better Auth en septembre 2025 |
| **Better Auth** (1.7.30) | Bibliothèque TypeScript ; comptes stockés **dans notre PostgreSQL** ; e-mail et mot de passe, sessions, double authentification et rôles inclus ; activement maintenue | Projet plus jeune ; schéma à générer et à migrer |
| Clerk (service hébergé) | Le plus rapide à mettre en place | Comptes hors de nos serveurs ; payant au-delà d'un seuil ; dépendance à un service externe |
| Keycloak, Authentik (serveurs d'identité) | Très complets (SSO, fédération) | Un service de plus, gourmand en mémoire ; disproportionné pour quelques utilisateurs |

## Décision

**Better Auth**, intégré à l'application Next.js :
- **Connexion par e-mail et mot de passe.** Les mots de passe sont hachés par la bibliothèque. Les sessions sont stockées dans le schéma `auth` de PostgreSQL (ADR-001).
- **Pas d'inscription libre.** Un membre de l'équipe crée chaque compte avec une commande d'administration (`npm run compte:creer`), qui donne un mot de passe provisoire. Le mot de passe est changé à la première connexion.
- **Pas d'envoi d'e-mail dans le MVP :** un mot de passe oublié est réinitialisé par l'équipe avec la même commande.
- **Deux rôles :** `gestionnaire` et `equipe`. Ils ne servent qu'à protéger les commandes d'administration.
- **Protection de toutes les pages et de toutes les routes `/api/v1`.** Sans session valide, la page renvoie vers la connexion et l'API répond 401 avec `{"erreur": "..."}`.
- **Limitation des tentatives de connexion :** elle est intégrée à Better Auth, et le proxy en ajoute une au niveau des requêtes.

## Conséquences

- Le compte de l'utilisateur sert d'identifiant à la mémoire de l'agent. **Seul cet identifiant technique est utilisé : ni le nom ni l'adresse e-mail ne sont envoyés au modèle** (ADR-008).
- L'adresse e-mail devient une **donnée personnelle** stockée dans la base :
  - elle est mentionnée dans la politique de confidentialité ;
  - elle est exclue des journaux ;
  - elle est supprimée sur demande.
- **Plus tard :** un service d'envoi d'e-mails, reporté, permettrait la réinitialisation en libre-service. Better Auth la prend en charge sans changer de bibliothèque.
- **Le tableau de bord de Coolify garde sa propre authentification**, avec double authentification (ADR-002). Les comptes de l'application ne donnent aucun accès au serveur.

**Sources (consultées le 15/12/2026) :**
- [LogRocket — meilleure bibliothèque d'authentification pour Next.js en 2026](https://blog.logrocket.com/best-auth-library-nextjs-2026/)
- [Better Stack — Better Auth, Auth.js, Auth0](https://betterstack.com/community/guides/scaling-nodejs/better-auth-vs-nextauth-authjs-vs-autho/)
- [dev.to — authentification Node.js auto-hébergée en 2026](https://dev.to/noorix1/self-hosted-nodejs-authentication-in-2026-9ao)
- Versions relevées sur npm le 15/12/2026 : `better-auth` 1.7.30 ; `next-auth` 4.24.15 (dernière version stable)
