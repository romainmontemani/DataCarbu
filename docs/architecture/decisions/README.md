# Fiches de décision (ADR) — DataCarbu

Chaque choix de technologie a sa fiche, toujours avec les mêmes rubriques :
- **contexte** ;
- **options étudiées** ;
- **décision** ;
- **conséquences**.

Les choix **imposés par l'entreprise** sont signalés comme tels. Leur fiche documente les conséquences et la manière d'utiliser l'outil, pas l'opportunité du choix.

**Date de toutes les fiches :** 15/12/2026. Les prix et les versions ont été relevés à cette date (sites officiels, registres npm et PyPI, comparatifs datés) et sont cités dans chaque fiche. Ils sont à revérifier au moment de commander ou d'installer.

| N° | Choix | Imposé ? | Décision | Statut |
|---|---|---|---|---|
| [ADR-001](ADR-001-base-postgresql.md) | Base de données | **Oui** | PostgreSQL 18, une seule base, un schéma par usage | Acceptée |
| [ADR-002](ADR-002-plateforme-coolify.md) | Plateforme de déploiement auto-hébergée | Coolify **ou** Dokploy | **Coolify** | Proposée |
| [ADR-003](ADR-003-hebergeur-vps.md) | Hébergeur et taille du VPS | Non | **OVHcloud VPS-2** en France : 4 vCPU, 8 Go, 75 Go NVMe | Proposée |
| [ADR-004](ADR-004-nom-de-domaine.md) | Bureau d'enregistrement du domaine | Non | **OVHcloud**, domaine en `.fr` | Proposée |
| [ADR-005](ADR-005-langage-api.md) | Langage et framework de l'API | Non | **TypeScript, route handlers Next.js** ; Python reste pour les données | Proposée |
| [ADR-006](ADR-006-interface.md) | Framework de l'interface | Non | **React avec Next.js** (rendu côté serveur et côté client) | Proposée |
| [ADR-007](ADR-007-agents-mastra.md) | Agents et workflows d'IA | **Oui** (Mastra) | Mastra **dans l'application Next.js**, outils en lecture seule | Acceptée |
| [ADR-008](ADR-008-modele-de-langage.md) | Fournisseur du modèle de langage | Non (choix de l'équipe) | **Groq, offre gratuite** (modèle gpt-oss-120b) ; pas d'Ollama en production | Acceptée |
| [ADR-009](ADR-009-authentification.md) | Authentification | Non | **Better Auth**, comptes dans PostgreSQL, sans inscription libre | Proposée |
| [ADR-010](ADR-010-depots-github.md) | Organisation GitHub | **Oui** (GitHub) | **Un seul dépôt** (monorepo), public depuis ADR-012 | Proposée |
| [ADR-011](ADR-011-serveur-agents.md) | Agents Mastra (lieu, outils, garde-fous) | Non | **Serveur Mastra séparé, interne**, outils par l'API REST, validation humaine | Proposée (remplace en partie ADR-007) |
| [ADR-012](ADR-012-site-public.md) | Accès au site | Non (choix du porteur du projet) | **Site public**, assistant ouvert sans plafond ; connexion pour les écrans de l'équipe seulement | Acceptée (remplace en partie ADR-009) |
| [ADR-013](ADR-013-deploiement-provisoire.md) | Déploiement provisoire | Non (choix du porteur du projet) | **Une application Coolify qui suit `dev`**, nom DuckDNS en HTTPS, en attendant `plein-carbu.fr` et staging | Acceptée (écart provisoire à ADR-004 et ADR-010) |

**Coût mensuel estimé du dispositif :**
- serveur : environ 7 à 8,50 € HT ;
- domaine : environ 0,65 € HT, soit 7,79 € HT par an ramenés au mois ;
- stockage des sauvegardes : quelques euros au plus, à chiffrer ;
- modèle de langage : 0 € (offre gratuite de Groq, sans garantie de service).

Les détails sont dans ADR-003, ADR-004 et ADR-008.

**Effets sur le document d'architecture :** ces fiches modifient la version 2 du [document d'architecture](../ARCHITECTURE.md) :
- le proxy HTTPS est celui de Coolify ;
- l'authentification se fait dans l'application ;
- un assistant Mastra arrive en lot M6.

Ces changements sont reportés dans le document et tracés dans le [journal de revue](../../../_bmad-output/journal-de-revue.md) (A-32 à A-37).
