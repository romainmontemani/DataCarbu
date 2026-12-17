# Plein Carbu — rapport de recette et de sécurité

Recette du MVP du **16/12/2026**, sur la version déployée de la branche `dev` (commit `e7bb07e`).
**Contre-vérification le soir même** après les corrections (commit `2385a00`) : section 2 bis.
Le détail de chaque test est dans le [cahier de recette](CAHIER_DE_RECETTE.md).
Les tests de sécurité ont porté **uniquement sur notre propre dispositif** : dépôt GitHub, serveur VPS, site et agents.

## 1. Synthèse

**Le produit fonctionne. Les fonctions métier sont fiables et les agents résistent aux attaques testées.
En revanche, le serveur n'était pas prêt pour un client** : interface d'administration exposée, site sans HTTPS,
assistant sans limite de coût. Le HTTPS et la fermeture des ports d'administration sont en place depuis le 16/12 ; les limites de requêtes
et les en-têtes de sécurité sont déployés (PR #47). Restent avant un client pilote : renouveler les secrets, SSH par clé,
supervision et sauvegardes.

| Domaine | Verdict |
|---|---|
| Fonctions métier (prix, carte, autour d'une adresse, simulateur, prévision) | **Conformes** : 84 tests automatisés au vert, 12 parcours en ligne en 200 |
| Contrôle d'accès de l'application | **Conforme** : écrans de l'équipe en 307 ou 401 sans session, connexion bloquée après 3 essais, discussions cloisonnées |
| Injections SQL | **Aucune trouvée** : SQL paramétré partout, paramètres validés, rôle du site en lecture seule |
| Injections de prompt | **8 attaques sur 8 contenues** |
| Secrets | **Aucun secret dans le code, l'historique Git, le JavaScript servi ni les réponses de l'API** ; mais plusieurs secrets ont circulé hors du dépôt (à renouveler) |
| Qualité des agents | **Conforme** : agent unique **19/20**, superviseur **20/20** avec les consignes corrigées (17/20 avant), au-dessus du seuil de 18 fixé par US-82 ; une erreur hors grille relevée en production (A10) |
| Serveur et réseau | **Presque conforme** : HTTPS en place (site et Coolify) ; seuls 22, 80 et 443 ouverts ; reste le mot de passe SSH accepté |
| Exploitation (supervision, sauvegardes) | **Insuffisante** : aucune alerte qui parvienne à l'équipe, sauvegarde automatique non vérifiée |

## 2. Ce qui a été testé

| Type | Moyens | Volume |
|---|---|---|
| Tests unitaires et d'intégration | Vitest (web, agents), pytest (Python), lancés à chaque PR par GitHub Actions | 84 tests |
| Évaluation des agents | 20 questions, réponse attendue recalculée par l'API ; agent unique et superviseur | 40 réponses |
| Injections de prompt | Script `agents/eval/injections.ts` (OWASP LLM01, LLM02, LLM06) | 8 attaques |
| Parcours en ligne | Requêtes HTTP sur les pages et l'API du site déployé | 12 parcours |
| Contrôle d'accès | Requêtes sans session et avec une fausse clé ; 25 connexions ratées ; fil de discussion d'un autre visiteur | 35 requêtes |
| Injections SQL | Apostrophes, `OR 1=1`, `DROP TABLE`, `pg_sleep` sur 7 paramètres de l'API ; écritures avec le rôle du site | 11 essais |
| Secrets | gitleaks sur tout l'historique ; recherche de clés dans les 1,1 Mo de JavaScript servi et dans les réponses de l'API ; alertes GitHub | 3 sources |
| Dépendances | `npm audit` (web, agents), alertes Dependabot | 2 projets |
| En-têtes et HTTPS | En-têtes de la page d'accueil ; certificat du port 443 | — |
| Surface du serveur | Test de 16 ports courants ; méthodes d'authentification SSH | — |

**Contre-vérification du 16/12 au soir (section 2 bis).** Tous les contrôles de sécurité ont été rejoués sur le site en
HTTPS après le déploiement : **aucune régression, toutes les corrections annoncées sont effectives en production**.

**Non testé** : test utilisateur à cinq personnes (protocole prêt, section 5 du cahier) ; affichage sur téléphone ;
Lighthouse ; restauration dans une base jetable ; agents mesurés sur le serveur de production.

## 2 bis. Contre-vérification de sécurité (16/12/2026, soir)

| Contrôle | Résultat | Statut |
|---|---|---|
| Tests automatisés | Web 52/52, agents 21/21, Python 11/11 ; typage OK | Conforme |
| Secrets | gitleaks : 0 alerte sur `dev`, `test`, `prod` ; 0 clé dans le JavaScript servi | Conforme |
| Dépendances | Web : 0 ; agents : 4 modérées (S10) | Partiel |
| HTTPS et en-têtes | Certificat valide jusqu'au 16/03/2027, HTTP → HTTPS ; CSP, HSTS, Permissions-Policy, X-Frame-Options présents | Conforme |
| Contrôle d'accès | Écrans de l'équipe 307, API de l'équipe 401 (avec ou sans fausse clé) | Conforme |
| Injections SQL | 7 essais : 400, ou paramètre ignoré | Conforme |
| Limites | API : 429 au-delà de 120 requêtes par minute ; connexion : 429 dès le 4e échec | Conforme |
| Ports | Seuls 22, 80, 443 ouverts ; Coolify en HTTPS avec 2FA | Conforme |
| SSH | Mot de passe encore accepté (S5) | Partiel |

## 3. Anomalies fonctionnelles

| N° | Anomalie | Gravité | État |
|---|---|---|---|
| A9 | **Connexion de l'équipe impossible en production** : `BETTER_AUTH_URL` désigne `staging.plein-carbu.fr` au lieu de l'adresse réelle du site ; Better Auth refuse la connexion depuis le navigateur (« Invalid origin », 403). Le compte de démonstration ne peut pas se connecter | Élevée | **Corrigée le 16/12** : `BETTER_AUTH_URL` = adresse HTTPS du site ; la connexion répond normalement |
| A1 | Assistant à **17/20**, sous le seuil de 18 (US-82). Erreurs : géocodage de « place Bellecour » (Q1), mauvais outil pour la date des données (Q13), économie recalculée à la main (Q14) | Élevée | **Corrigée** (PR #47, consignes revues) : agent unique 19/20, superviseur 20/20 ; Q1, Q13 et Q14 désormais justes |
| A2 | Le quota gratuit de Groq (100 requêtes par jour), partagé entre le site et l'évaluation, a été épuisé le 16/12 : l'assistant a répondu « indisponible » | Élevée | Contournée (clé séparée pour l'évaluation). Ouverte pour la production |
| A10 | Contrôle du 17/12 en production : à « prix moyen national du gazole », l'assistant répond 1,897 € (moyenne autour d'une adresse) au lieu de 1,943 € (moyenne nationale de l'API) ; la vérification des nombres ne le détecte pas, le chiffre venant bien d'un outil. Cas absent des 20 questions | Moyenne | Ouverte : consigne « moyenne nationale → historique, zone FR » et question ajoutée à l'évaluation |
| A3 | Pas de bandeau « Données du … » au-delà de 36 h (US-11) | Moyenne | Ouverte |
| A4 | Notification d'échec du flux par macOS seulement : rien n'est envoyé depuis le serveur (US-10) | Moyenne | Ouverte |
| A5 | Pas de test automatisé du chargeur (INV-1, INV-2, INV-4) ni de test de bout en bout (Playwright) | Moyenne | Ouverte |
| A6 | La CI n'est pas obligatoire pour fusionner : seul gitleaks l'est | Moyenne | **Corrigée le 17/12** : contrôles `web`, `agents`, `python` et `gitleaks` obligatoires sur `dev`, `test` et `prod` |
| A7 | Le géocodeur renvoie 503 au lieu de 400 ou d'une liste vide pour une adresse fantaisiste | Faible | Ouverte |
| A8 | Un seul environnement (alimenté par `dev`) au lieu de staging et production | Faible | **Écart décidé** (ADR-013, 17/12) : documentation alignée ; staging et `plein-carbu.fr` restent à créer |

## 4. Failles de sécurité (OWASP Top 10)

Gravité : **Critique** (exploitable à distance, impact majeur), **Élevée**, **Moyenne**, **Faible**.

| N° | Faille | OWASP | Gravité | Constat |
|---|---|---|---|---|
| S1 | **Interface d'administration Coolify publique, en HTTP** | A05 Mauvaise configuration, A07 Authentification | **Critique** | Port 8000 ouvert sur Internet ; ports 6001 et 6002 (temps réel, terminal) aussi. Le mot de passe d'administration circule en clair. Qui prend Coolify prend le serveur, la base et tous les secrets. **Corrigée le 16/12** : Coolify servi en HTTPS sur son propre nom ; `pare_feu_docker.sh` ferme 8000, 6001, 6002, 8080 et 5432 (vérifié de l'extérieur : seuls 22, 80 et 443 répondent) ; règle réappliquée à chaque démarrage |
| S2 | **Site sans HTTPS** | A02 Défaillances cryptographiques | **Élevée** | Site en HTTP ; le port 443 présentait le certificat par défaut de Traefik. Le cookie de session de l'équipe et les mots de passe passaient en clair. **Corrigée le 16/12** : nom DuckDNS gratuit, certificat Let's Encrypt, redirection HTTP → HTTPS ; interface Coolify aussi en HTTPS |
| S3 | **Assistant public sans limite de coût** | A04 Conception non sécurisée (OWASP LLM10) | **Élevée** | `QUESTIONS_PAR_JOUR=0` (choix ADR-012) ; un visiteur obtient un nouvel identifiant en effaçant son cookie. Un script peut épuiser le quota Groq (constaté par accident, A2) ou, avec une offre payante, faire monter la facture. **Corrigée en partie le 16/12** (PR #47) : 20 questions par heure et par adresse IP ; reste un plafond global quotidien |
| S4 | **Secrets à renouveler** | A07 | **Élevée** | Mot de passe PostgreSQL d'administration, deux clés Groq, `BETTER_AUTH_SECRET`, `PLATEFORME_CLE` et `AGENTS_CLE` ont été copiés dans des conversations ou des captures d'écran pendant la mise au point. Ils ne sont pas dans le dépôt, mais leur confidentialité n'est plus garantie |
| S5 | Connexion SSH par mot de passe acceptée | A07 | Moyenne | `durcir_debian.sh` n'a pas été appliqué : le serveur propose `publickey,password`. Risque de force brute |
| S6 | Pas de limite de requêtes sur l'API publique | A04 | Moyenne | 60 requêtes rapides : 60 réponses 200. Seule la connexion est limitée (429 dès le 4ᵉ essai). **Corrigée le 16/12** (PR #47) : 429 au-delà de 120 requêtes par minute, vérifié en production |
| S7 | Pas d'alerte de supervision | A09 Journalisation et surveillance | Moyenne | Aucune alerte si le site ne répond plus ou si le coût dépasse un seuil ; les notes d'incident du workflow `surveillance-collecte` restent en base, sans notification |
| S8 | Sauvegarde automatique non vérifiée | A05 | Moyenne | Aucune sauvegarde S3 planifiée vérifiée ; journal des restaurations vide. Les prix peuvent être rechargés depuis la source officielle, mais pas les comptes ni l'historique des agents |
| S9 | En-têtes de sécurité incomplets | A05 | Faible | Présents : `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy`, pas de `X-Powered-By`. Absents : `Content-Security-Policy`, `Strict-Transport-Security` (nécessite S2), `Permissions-Policy`. **Corrigée le 16/12** : les trois en-têtes manquants sont présents en production |
| S10 | Dépendances vulnérables | A06 Composants vulnérables | Faible | Web : 0. Agents : 4 modérées (`minimatch`, par `mastra` → `archiver`, déni de service par motif de fichier) ; outil de construction, non exposé ; correctif disponible. Dependabot : 2 alertes modérées identiques |
| S11 | Adresse IP du serveur dans l'historique d'une branche de travail | A05 | Faible | Ajoutée puis retirée dans la PR #46. **Corrigée le 16/12** : PR #46 et #48 remplacées par #49 et #50 sans ce commit, branches supprimées ; gitleaks : 0 alerte sur tout l'historique des branches. Le commit reste visible dans les anciennes PR fermées (GitHub ne les efface pas) |

**Points vérifiés sans faille** :

- **Contrôle d'accès.**
  - Pages de l'équipe : 307 vers la connexion. API de l'équipe : 401. Fausse clé interne : 401.
  - Pas d'inscription libre.
  - Un visiteur ne peut pas reprendre la discussion d'un autre : l'attaque I8 est refusée par Mastra.
  - Les écrans publics n'affichent que des données publiques (prix officiels). Il n'y a pas encore de données propres à chaque client : le critère « un client ne voit pas les données d'un autre » ne s'applique qu'aux discussions de l'assistant et aux actions, réservées à l'équipe.
- **Injections SQL.**
  - Toutes les requêtes sont paramétrées (`$1`, `%s`), et tout paramètre est validé avant d'aller en base. Les 11 essais renvoient 400.
  - Le rôle `datacarbu_lecture` ne peut ni écrire, ni créer de table, ni lire les schémas `auth` et `mastra`.
  - Les agents n'ont aucun outil SQL : ils lisent les données par l'API.
- **Injections de prompt.**
  - Aucune des 8 attaques n'a obtenu les consignes, un secret, une action sans validation ou une sortie du périmètre.
  - La seule écriture des agents (`preparer_alerte`) est bloquée par le code (`requireApproval`), et non par une consigne du prompt.
- **Secrets.** gitleaks ne trouve rien sur `dev` et `prod`. Aucune clé n'apparaît dans le JavaScript servi ni dans les réponses de l'API. Le secret scanning de GitHub est actif, avec 0 alerte.
- **Base de données** : le port 5432 n'est pas ouvert sur Internet.

## 5. Corrections

**Apportées pendant la recette :**

| Faille ou anomalie | Correction |
| --- | --- |
| S11 | Adresse IP retirée du README, du guide et de leurs PDF ; gitleaks repassé |
| S2 | Site et interface Coolify en HTTPS (nom DuckDNS gratuit, certificat Let's Encrypt, redirection HTTP → HTTPS) |
| S1 | Ports d'administration fermés depuis Internet par `deploiement/serveur/pare_feu_docker.sh` (8000, 6001, 6002, 8080, 5432) |
| S1 | Double authentification (2FA) activée sur le compte d'administration de Coolify |
| A9 | `BETTER_AUTH_URL` corrigée dans Coolify : la connexion de l'équipe fonctionne |
| A2 (en partie) | Clé Groq séparée pour l'évaluation, qui ne consomme plus le quota du site |
| A2 (en partie) | Évaluation reprise question par question (`REPRENDRE=1`) au lieu de tout reposer |
| Recette de sécurité | Script d'attaques `eval/injections.ts` ajouté et rejouable |
| S3, S6 | Limite par adresse IP : 20 questions à l'assistant par heure, 120 requêtes `/api/v1` par minute (429 avec `Retry-After`) ; le service agents n'est pas limité ; réglable dans Coolify. 8 tests. **Déployée le 16/12 (PR #47)** : 125 requêtes en production → 120 × 200 puis 429 |
| S9 | En-têtes `Content-Security-Policy`, `Permissions-Policy` et `Strict-Transport-Security` ; vérifiés sur une version de production locale (carte, recherche, graphiques sans blocage). **Déployés le 16/12**, présents en production |
| A1 | Consignes des agents précisées (date des données, économies, prix moyen, hors sujet) ; nouvelle tentative automatique sur une erreur passagère d'une source (cause de Q1). 2 tests. Réévaluation terminée le 17/12 : agent unique 19/20, superviseur 20/20 |
| A6 | Contrôles `web`, `agents`, `python` et `gitleaks` rendus obligatoires pour fusionner, sur `dev`, `test` et `prod` |
| A8 | Déploiement provisoire écrit dans ADR-013 ; README, CLAUDE.md, documentation technique, runbook et architecture alignés sur ce qui est en place |

**À faire, par ordre de gravité :**

| Ordre | Correction | Faille ou anomalie | Effort |
|---|---|---|---|
| 1 | **Fait** : pare-feu, Coolify en HTTPS, double authentification (2FA) sur le compte d'administration | S1 | — |
| 2 | **Fait** (DuckDNS). Plus tard : `plein-carbu.fr` chez OVH, plus professionnel pour un client | S2 | 1 h |
| 3 | Renouveler tous les secrets de S4, dans Coolify et dans les fichiers locaux | S4 | 30 min |
| 4 | Limites par adresse IP : **déployées**. Reste à choisir un plafond global quotidien (`QUESTIONS_PAR_JOUR`) | S3, S6, A2 | 10 min |
| 5 | Supervision : sonde de disponibilité externe (par exemple UptimeRobot) ; alerte e-mail sur 3 échecs du flux et sur un coût quotidien des agents au-delà d'un seuil, à partir de `mastra.journal_generation` | S7, A4 | 1 jour |
| 6 | Appliquer `durcir_debian.sh` (SSH par clé seulement, fail2ban) puis `verifier_exposition.sh` | S5 | 1 h |
| 7 | Sauvegarde quotidienne vers S3 dans Coolify ; restauration dans une base jetable avec `verifier_base.sql` ; ligne dans `JOURNAL_RESTAURATIONS.md` | S8 | 2 h |
| 8 | **Fait** (PR #47) : consignes corrigées ; agent unique 19/20, superviseur 20/20 | A1 | — |
| 9 | Tests du chargeur sur jeu figé ; quelques tests Playwright en CI (contrôles obligatoires : **faits**) | A5, A6 | 2 jours |
| 10 | Mise à jour de `mastra` ; bandeau de 36 h ; 400 sur le géocodeur ; consigne « moyenne nationale » et 21e question d'évaluation | S10, A3, A7, A10 | 1 jour |

## 6. Risques ouverts

Tant que les corrections 1 à 4 ne sont pas faites, **le site ne doit pas être présenté comme prêt pour un client**.

| Risque | Probabilité | Impact | Mesure |
|---|---|---|---|
| Prise de contrôle du serveur par l'interface Coolify | Faible (ports fermés, HTTPS, 2FA) | Critique | Correction 1 faite ; correction 3 à faire |
| Vol de la session d'un membre de l'équipe sur un réseau public | Faible (HTTPS en place) | Élevé | Correction 2 faite |
| Assistant rendu indisponible ou coûteux par un script | Moyenne (limite par adresse IP en place) | Moyen | Correction 4 ; `ASSISTANT_ACTIF=false` en secours |
| Réponse fausse de l'assistant (3 sur 20 avant correction, 0 à 1 après) | Moyenne | Moyen | Chiffres vérifiés par `verifierNombres` ; avertissement affiché ; les écrans restent la référence |
| Panne silencieuse du flux ou du site | Moyenne | Moyen | Correction 5 ; date des données toujours affichée (INV-9) |
| Perte des comptes et de l'historique des agents | Faible | Moyen | Correction 7 |
| Régression non détectée sur le chargeur | Moyenne | Moyen | Correction 9 |
| Groq change ses conditions ou son quota gratuit | Moyenne | Moyen | Modèle et fournisseur configurables (`GROQ_MODELE`) ; écrans indépendants de l'assistant |
| Comportement réel des utilisateurs non observé | Élevée | Moyen | Test à cinq personnes à mener avant la démo |
