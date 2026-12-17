# DataCarbu — Environnements, sécurité, budget (MVP)

Pour la revue d'architecture, avant toute commande. 15/12/2026. Complète l'[architecture](ARCHITECTURE.md) et les [fiches de décision](decisions/README.md).

> **État au 17/12/2026** : un seul environnement, qui suit `dev`, sur un nom DuckDNS en HTTPS ; staging et `plein-carbu.fr`
> restent la cible ([ADR-013](decisions/ADR-013-deploiement-provisoire.md)). Ce document décrit la cible.

**Domaine de production : `plein-carbu.fr`.** Le nom `plein_carbu.fr` est impossible : le tiret bas est interdit dans un nom de domaine et bloque le certificat HTTPS. La mise en place pas à pas est dans le [runbook](../runbook/RUNBOOK_MISE_EN_PLACE.md).

## 3. Environnements

### Deux environnements sur le même VPS

| | **Préproduction** | **Production** |
|---|---|---|
| Adresse | `staging.plein-carbu.fr` | **`plein-carbu.fr`** (`www.` redirigé) |
| Branche Git déployée | `test`, à chaque promotion depuis `dev` | `prod`, seulement par promotion depuis `test` |
| Base de données | Ressource Coolify séparée. Schéma `public` restauré chaque nuit depuis la sauvegarde de la production (données publiques). Schémas `auth` et `mastra` **jamais copiés** | Ressource Coolify, sauvegardée chaque nuit |
| Comptes | Comptes de test de l'équipe seulement | Gestionnaires réels |
| Tâches planifiées | Chargement à 9 h, prévisions le mardi à 9 h : jamais en même temps que la production | Chargement à 7 h, prévisions le lundi à 8 h |
| Assistant Mastra | Clé Groq distincte, 10 questions par jour au maximum | Clé Groq distincte, 25 questions par jour au maximum |
| Secrets | Variables de l'environnement « staging » dans Coolify | Variables de l'environnement « production » dans Coolify |
| Limites de mémoire (Docker) | Application 0,5 Go, tâches 2,5 Go, base 0,5 Go | Application 1 Go, tâches 3 Go, base 1 Go |

- **Tableau de bord de Coolify :** `admin.plein-carbu.fr`, réservé à 2 administrateurs, avec double authentification.
- **Pourquoi un seul VPS :**
  - coût nul pour la préproduction ;
  - les tâches lourdes ne se chevauchent jamais ;
  - les limites de mémoire empêchent la préproduction d'affamer la production.
- **Quand passer à un second VPS (≈ 8 € HT par mois) :** à l'arrivée d'un deuxième client, ou si la préproduction perturbe la production une seule fois.

### Passer de la préproduction à la production

1. **Pull request vers `dev`, puis `dev` → `test`.** Elle passe les tests de GitHub Actions (Python et TypeScript, base éphémère) et une relecture humaine.
2. **Fusion.** Coolify déploie automatiquement la préproduction, et les migrations SQL s'appliquent sur la copie des données de la nuit.
3. **Vérification en préproduction**, avec une liste écrite dans `deploiement/RECETTE.md` :
    - connexion ;
    - liste des stations ;
    - `/api/v1/etat` ;
    - historique et prévisions ;
    - assistant, si le changement le touche (5 questions du jeu de test).
4. **Promotion.** Pull request `test` → `prod`, approuvée par une deuxième personne.
5. **Avant la fusion,** sauvegarde manuelle de la production depuis Coolify (`pg_dump`), si une migration est incluse.
6. **Fusion.** Coolify déploie la production avec le même commit que celui testé en préproduction. Les migrations s'appliquent.
7. **Contrôle rapide de la production :** connexion, `/api/v1/etat`, une page de stations.
8. **Retour arrière :**
    - le code : bouton « rollback » de Coolify (image précédente conservée sur le serveur) ;
    - la base : Coolify **n'annule pas** les migrations. Chaque migration a donc son script inverse, et on restaure la sauvegarde de l'étape 5 si besoin.

**Règle :** aucune modification directe en production. Ni code, ni SQL, ni variable sans passage par la préproduction, sauf correctif de sécurité urgent, qui doit être documenté après coup.

## 4. Sécurité dès la conception

### Données et sensibilité

| Donnée | Où | Sensibilité | Données personnelles au sens du RGPD ? |
|---|---|---|---|
| Prix, stations, prévisions | `public` | Publique. Ce qui compte, c'est son **intégrité** : un faux prix ferait perdre de l'argent | Non |
| Comptes : e-mail, mot de passe haché, sessions | `auth` | **Élevée** | **Oui** |
| Conversations avec l'assistant (questions, réponses) | `mastra` | **Moyenne** : peuvent révéler des trajets ou des habitudes | **Oui**, rattachées à un compte |
| Journaux du proxy et de l'application (adresses IP, requêtes) | Coolify, sur le serveur | Moyenne | **Oui** (adresse IP) |
| Secrets : mots de passe des rôles, clé Groq, accès S3, compte OVHcloud | Coolify, gestionnaire de mots de passe de l'équipe | **Critique** | Non |
| Sauvegardes | Stockage S3 OVHcloud | Comme la base, donc **élevée** | **Oui** |

### Qui a accès à quoi

| Qui | Accès | Pas d'accès |
|---|---|---|
| Gestionnaire | Son compte, le site, l'assistant, ses propres conversations | Les conversations des autres ; l'API sans session |
| Développeur | GitHub (branches, pull requests), préproduction, base locale | Variables et base de production, SSH de production |
| Administrateurs (2 personnes, nominatives) | Coolify, SSH par clé, compte OVHcloud, console Groq | — (accès journalisés) |
| Application Next.js | Rôle `datacarbu_lecture` (SELECT), `datacarbu_auth`, `datacarbu_mastra` | Écriture dans `public` |
| Tâches Python | Rôle `datacarbu_chargeur` | Schémas `auth` et `mastra` |
| Agent Mastra | 4 outils en lecture seule, filtrés par l'identifiant de session | SQL, écriture, Internet, autres comptes |
| Groq | La question et les résultats des outils | Nom, e-mail, identifiant de compte, autres données |
| Agents IA de développement (Claude Code) | Le dépôt (le code) | Secrets, données et serveurs de production |

### Où sont les secrets

- **Production et préproduction :** dans les variables d'environnement de Coolify, séparées par environnement. Une clé de préproduction n'ouvre rien en production.
- **Équipe :** dans un gestionnaire de mots de passe partagé (compte OVHcloud, Coolify, Groq, codes de récupération de la double authentification).
- **Jamais :** dans Git, dans GitHub Actions ou dans le navigateur. La détection de secrets et le blocage à l'envoi de GitHub sont activés sur le dépôt.
- **Rotation :** clés et mots de passe des rôles renouvelés tous les 6 mois, et immédiatement en cas de départ ou de doute.
- **Avant la migration :** changer le mot de passe actuel de la base, qui a été affiché en clair hors du fichier `.env`.

### Principaux risques et réponses

| Risque | Mesures |
|---|---|
| **Intrusion sur le serveur** | Pare-feu **réseau** OVHcloud : seuls 22, 80 et 443 sont ouverts, et les ports 8000, 6001 et 6002 de Coolify sont fermés (Docker contourne UFW). SSH par clé uniquement, sans `root`, avec fail2ban. Mises à jour de sécurité automatiques ; Coolify et les images Docker mis à jour chaque mois. Base sans port publié. Coolify protégé par double authentification. Limitation des requêtes au proxy et des tentatives de connexion (Better Auth). |
| **Fuite de clés d'API** | Clés dans Coolify uniquement, jamais côté navigateur. Détection de secrets de GitHub. Une clé par environnement. Plafond dans l'application : 25 questions par jour. Clé révoquée et remplacée en 5 minutes depuis la console Groq. Offre gratuite, donc une clé volée **ne coûte rien**, mais elle épuise le quota : alerte si plus de 10 % de réponses sans IA. |
| **Injection de requête (prompt injection) contre l'agent** | Textes non fiables : la question, mais aussi les **noms et adresses de stations** issus du flux public. Ces textes ne peuvent rien déclencher : outils en **lecture seule**, rôle SQL sans écriture, aucun SQL généré, aucun accès Internet, aucun outil d'action. L'identifiant de l'utilisateur vient de la **session**, jamais du texte, donc l'agent ne peut pas lire la conversation d'un autre. 4 appels d'outils au plus par question. Réponse affichée **en texte brut** : pas de lien ni d'image, donc pas de fuite par une URL. Vérification des nombres, puis réponse sans IA si elle échoue. Jeu de 10 attaques connues dans le gate de mise en service. |
| **Perte de données** | `pg_dump` quotidien de la production vers le stockage S3 OVHcloud, **dans une autre ville que le serveur**, chiffré, gardé 30 jours (56 Mo par sauvegarde, mesuré le 15/12/2026). **Test de restauration chaque nuit**, puisque la préproduction est restaurée depuis la sauvegarde de la production : une sauvegarde illisible se voit le lendemain. Perte maximale de 24 h. Reconstruction complète en moins d'une journée. En dernier recours, les prix publics se rechargent depuis les fichiers annuels officiels. |
| **Compte OVHcloud ou GitHub compromis** | Double authentification obligatoire, 2 administrateurs, codes de récupération dans le gestionnaire de mots de passe. Branche `production` protégée : 2 personnes pour promouvoir. |
| **Dépendance npm ou pip piégée** | Versions épinglées (fichiers de verrouillage), Dependabot, revue mensuelle groupée, tests en préproduction avant la production. |

### RGPD

- **Hébergement :**
  - serveur, base et journaux chez OVHcloud, **en France** ;
  - sauvegardes chez OVHcloud, en France, dans une autre ville ;
  - GitHub ne contient que le code, sans données.
- **Ce qui part chez le fournisseur du modèle (Groq, États-Unis) :**
  - le texte de la question ;
  - les résultats des outils, qui sont des données publiques.
  - **Ne partent jamais :** le nom, l'e-mail, l'identifiant de compte ou l'historique des autres utilisateurs.
- **Risque résiduel :** l'utilisateur peut lui-même écrire une donnée personnelle dans sa question.
  - Mention sous le champ de saisie : « Ne saisissez pas de données personnelles ».
  - Les adresses e-mail et les numéros de téléphone repérés sont masqués avant l'envoi.
- **Transfert hors de l'Union européenne :**
  - Groq propose un accord de traitement des données (DPA) qui renvoie aux clauses contractuelles types de l'Union européenne ;
  - **à vérifier avant la mise en service de l'assistant :** que ce DPA couvre l'offre gratuite, et si Groq est certifié au Data Privacy Framework ;
  - option « zéro conservation » de Groq activée ;
  - IF la vérification échoue, THEN on passe à Mistral (France, environ 0,50 $ par mois au volume du pilote). C'est une ligne de réglage.
- **Registre des traitements :** 3 traitements.

| Traitement | Base légale | Durée de conservation |
|---|---|---|
| Comptes | Exécution du contrat | Jusqu'à la suppression du compte |
| Conversations avec l'assistant | Intérêt légitime, avec désactivation possible | 90 jours, puis suppression automatique |
| Journaux | Intérêt légitime (sécurité) | 30 jours |

- **Sous-traitants :** OVHcloud (France), Groq (États-Unis), GitHub (code seulement, sans données personnelles des utilisateurs).
- **Droits des personnes :**
  - suppression du compte et des conversations par une commande d'administration, sous 30 jours ;
  - export des conversations sur demande ;
  - une page « Confidentialité » sur le site.

## 5. Budget mensuel

**Volume réaliste retenu :**
- **pilote :** 1 gestionnaire, 10 questions par jour ouvré, soit environ 220 questions par mois ;
- **après le pilote :** 10 gestionnaires, 5 questions par jour ouvré, soit environ 1 100 questions par mois ;
- **par question :** environ 6 000 jetons en entrée et 1 500 en sortie, en 2 à 4 appels. C'est une estimation, à mesurer pendant le gate.

| Poste | Hypothèse | Pilote, HT par mois | Après le pilote, HT par mois |
|---|---|---|---|
| VPS OVHcloud VPS-2 (production et préproduction) | 4 vCPU, 8 Go, 75 Go, France | 7,21 à 8,49 € | 7,21 à 8,49 € |
| Domaine `.fr` (OVHcloud) | 7,79 € HT par an | 0,65 € | 0,65 € |
| Stockage des sauvegardes (S3 OVHcloud) | 56 Mo × 30 jours ≈ 1,7 Go ; ≈ 0,007 à 0,014 € par Go | < 0,05 € | < 0,10 € (base deux fois plus grosse) |
| Modèle de langage (Groq, gpt-oss-120b) | Pilote : environ 40 requêtes par jour, sous le quota gratuit | **0 €** | **≈ 2 à 3,50 $** : 50 questions par jour dépassent le quota gratuit ; plan payant à 0,15 $ / 0,60 $ par million de jetons, ou 0,33 $ / 0,71 $ si la hausse annoncée le 01/12/2026 se confirme |
| **Total** | | **≈ 8 à 9,20 € HT** | **≈ 10 à 12,50 € HT** |

**Ce qui n'est pas compté :**
- le temps de l'équipe ;
- Claude Code et les outils de développement, payés par l'équipe en dehors du dispositif ;
- un second VPS si la préproduction doit être séparée : + 7,21 à 8,49 € HT.

**À confirmer avant de commander :** les prix sur la page de commande OVHcloud, la disponibilité de `plein-carbu.fr` (libre le 15/12/2026 ; `plein_carbu.fr` est impossible, le tiret bas étant interdit), les quotas gratuits de Groq dans sa console et la couverture de l'offre gratuite par son DPA.

**Sources (15/12/2026) :**
- Coolify : [retour arrière](https://coolify.io/docs/applications/deployments/rollbacks), [sauvegardes](https://coolify.io/docs/databases/backups), [pare-feu](https://coolify.io/docs/knowledge-base/server/firewall)
- Groq : [DPA](https://console.groq.com/docs/legal/customer-data-processing-addendum), [Your Data](https://console.groq.com/docs/your-data), [tarifs (morphllm.com)](https://www.morphllm.com/groq-pricing), [hausse annoncée (pricingsaas.com)](https://pricingsaas.com/news/article/groq-raised-gpt-oss-120b-and-20b-token-prices), [quotas gratuits](https://fireplexity.org/groq-free-tier/)
- OVHcloud : [stockage objet](https://www.ovhcloud.com/fr/public-cloud/object-storage/), [comparatif hackceleration.com](https://hackceleration.com/fr/labs/meilleur/stockage-objet)
- Prix du VPS et du domaine : voir ADR-003 et ADR-004
