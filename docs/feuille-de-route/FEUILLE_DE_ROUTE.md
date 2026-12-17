# Plein Carbu — feuille de route du MVP

Mise à jour : 15/12/2026. **Document généré** depuis `feuille_de_route.json` : modifier le JSON, puis
`python3 deploiement/github/feuille_de_route.py markdown`. L'avancement réel est sur le **tableau GitHub Projects** ;
son instantané de chaque semaine est dans [hebdo/](hebdo/).

> **État réel au 17/12/2026.** Le MVP est en ligne, en HTTPS, sur un nom DuckDNS provisoire : une seule application suit `dev`,
> sans staging ni `plein-carbu.fr` pour l'instant ([ADR-013](../architecture/decisions/ADR-013-deploiement-provisoire.md)). Ce qui est vérifié, story par story,
> est dans le [cahier de recette](../recette/CAHIER_DE_RECETTE.md) ; les écarts et les risques sont dans le [rapport de recette et de sécurité](../recette/RAPPORT_RECETTE_SECURITE.md).

## Hypothèses

- Sprints d'une semaine, du lundi au vendredi ; revue et planification le lundi matin.
- Pause de fin d'année du 21/12/2026 au 01/01/2027 (à confirmer par l'équipe).
- Capacité supposée : 10 à 12 points par sprint pour l'équipe ; à recalculer après S1 avec la vélocité réelle.
- Points : 1 = moins d'une demi-journée, 2 = une journée, 3 = deux jours, 5 = trois à quatre jours.

## Jalons

| Jalon | Échéance | Atteint quand… |
|---|---|---|
| **J0 — Fondations prêtes** | 18/12/2026 | Dépôt protégé, CI verte, CLAUDE.md fusionné, tableau partagé avec les professeurs |
| **J1 — Données fiables** | 15/01/2027 | Règles INV-2 à INV-4 en base et testées ; prévisions par script ; OQ-10 tranchée |
| **J2 — Application complète en local** | 29/01/2027 | API v1 et page conformes à la charte et aux maquettes ; Flask retiré |
| **J3 — En ligne (staging et production)** | 05/02/2027 | plein-carbu.fr en HTTPS, connexion, sauvegarde restaurée, déploiement par PR |
| **J4 — Démonstration aux clients pilotes** | 19/02/2027 | Démo jouée en production devant au moins un gestionnaire pilote ; retours notés |

## Sprints

| Sprint | Dates | Objectif | Stories | Points |
|---|---|---|---|---|
| S0 | 15/12/2026 → 18/12/2026 | Fondations : dépôt, protections, CI, CLAUDE.md, tableau | US-01, US-02, US-03, US-05, US-06, US-10, US-60 | 17 |
| S1 | 04/01/2027 → 08/01/2027 | Tests Python, vue des prix valides, rôles, maquettes, domaine | US-04, US-20, US-21, US-64, US-70 | 11 |
| S2 | 11/01/2027 → 15/01/2027 | Agrégats en base, script de prévision, gate XGBoost, bandeau 36 h | US-07, US-11, US-23, US-50, US-51 | 12 |
| S3 | 18/01/2027 → 22/01/2027 | API stations et prévisions, serveur sécurisé | US-22, US-52, US-71 | 10 |
| S4 | 25/01/2027 → 29/01/2027 | Interface complète sans Flask, autour de moi, charte, déploiement continu | US-61, US-62, US-63, US-74 | 13 |
| S5 | 01/02/2027 → 05/02/2027 | Base de production, sauvegardes, connexion, tâches planifiées | US-12, US-72, US-73, US-75 | 10 |
| S6 | 08/02/2027 → 12/02/2027 | Assistant Mastra et son gate | US-80, US-81, US-82 | 10 |
| S7 | 15/02/2027 → 19/02/2027 | Recette et démonstration aux clients pilotes | US-90 | 3 |

## Dépendances (chemin vers la démo)

```mermaid
flowchart LR
  US01[US-01] --> US02[US-02]
  US01[US-01] --> US03[US-03]
  US03[US-03] --> US04[US-04]
  US01[US-01] --> US06[US-06]
  US72[US-72] --> US12[US-12]
  US04[US-04] --> US20[US-20]
  US20[US-20] --> US21[US-21]
  US20[US-20] --> US22[US-22]
  US20[US-20] --> US23[US-23]
  US04[US-04] --> US50[US-50]
  US50[US-50] --> US51[US-51]
  US50[US-50] --> US52[US-52]
  US23[US-23] --> US61[US-61]
  US52[US-52] --> US61[US-61]
  US22[US-22] --> US62[US-62]
  US64[US-64] --> US62[US-62]
  US64[US-64] --> US63[US-63]
  US70[US-70] --> US71[US-71]
  US71[US-71] --> US72[US-72]
  US21[US-21] --> US72[US-72]
  US72[US-72] --> US73[US-73]
  US02[US-02] --> US74[US-74]
  US71[US-71] --> US74[US-74]
  US74[US-74] --> US75[US-75]
  US64[US-64] --> US75[US-75]
  US61[US-61] --> US80[US-80]
  US75[US-75] --> US80[US-80]
  US80[US-80] --> US81[US-81]
  US81[US-81] --> US82[US-82]
  US73[US-73] --> US90[US-90]
  US75[US-75] --> US90[US-90]
  US63[US-63] --> US90[US-90]
  US12[US-12] --> US90[US-90]
```

## Epics et user stories

### E00 — Fondations et pilotage

Dépôt Git protégé, CI, règles pour les agents, tableau de suivi. Rien ne se code avant. *Source : PRD « Préalable », AD-10, AD-11.*

#### US-01 — Mettre le projet sous Git et le publier sur GitHub

*En tant que membre de l'équipe, je veux un dépôt GitHub unique pour partager le code et le faire relire.*

Sprint **S0** · jalon **J0** · 2 pts · statut **En revue** · dépend de : aucune

Critères d'acceptation :

- [ ] Le dépôt `plein-carbu` existe dans l'organisation, avec les branches `dev`, `test` et `prod`
- [ ] Le premier commit ne contient ni `.env`, ni CSV de données, ni sauvegarde (vérifié par `git ls-files`)
- [ ] `gitleaks git .` ne signale aucun secret sur l'historique
- [ ] La décision public / GitHub Team / Education est notée dans ADR-010

#### US-02 — Protéger dev, test et prod, activer la détection de secrets

*En tant qu'équipe, je veux qu'aucun changement n'arrive en staging ou en production sans relecture, pour éviter les erreurs et les fuites.*

Sprint **S0** · jalon **J0** · 2 pts · statut **En revue** · dépend de : US-01

Critères d'acceptation :

- [ ] Un `git push` direct sur `dev`, `test` ou `prod` est refusé
- [ ] Une PR ne peut être fusionnée qu'avec 1 approbation d'un autre membre et le contrôle `gitleaks` au vert
- [ ] Les professeurs ont un accès en lecture et peuvent commenter les PR
- [ ] `configurer_github.sh` a été exécuté et sa sortie jointe à l'issue

#### US-03 — Intégration continue : tests web et secrets à chaque PR

*En tant que relecteur, je veux que les tests tournent seuls sur chaque PR pour relire du code qui fonctionne.*

Sprint **S0** · jalon **J0** · 2 pts · statut **À faire** · dépend de : US-01

Critères d'acceptation :

- [ ] Le workflow `tests.yml` lance `npm ci`, `npm test`, `npm run typecheck` et `npm run build` dans `web/`
- [ ] Le contrôle est obligatoire dans le ruleset
- [ ] Une PR de test avec un test cassé est bloquée

#### US-04 — Tests Python du chargeur sur un jeu figé

*En tant que développeur, je veux tester le chargeur sans Internet pour modifier le pipeline sans peur.*

Sprint **S1** · jalon **J1** · 3 pts · statut **À faire** · dépend de : US-03

Critères d'acceptation :

- [ ] pytest épinglé dans `etl/requirements.txt` ; dossier `etl/tests/` avec un petit fichier XML figé
- [ ] Test d'idempotence : charger deux fois le même fichier donne les mêmes comptes (INV-1)
- [ ] Test des seuils : un prix à 0,29 € ou 4,01 € est rejeté
- [ ] La CI lance pytest sur une base PostgreSQL de service

#### US-05 — CLAUDE.md : briefing permanent des agents

*En tant que membre de l'équipe qui code avec Claude Code, je veux un briefing chargé à chaque session pour que l'agent suive nos conventions.*

Sprint **S0** · jalon **J0** · 1 pts · statut **En revue** · dépend de : aucune

Critères d'acceptation :

- [ ] `CLAUDE.md` à la racine, moins de 200 lignes, avec liens PRD, architecture, charte, maquettes
- [ ] Stack, structure, commandes, conventions, règles justifiées, définition de « terminé »
- [ ] Fichiers complémentaires `web/CLAUDE.md` et `etl/CLAUDE.md`
- [ ] Relu et approuvé en PR

#### US-06 — Tableau GitHub Projects et feuille de route

*En tant qu'équipe et professeurs, nous voulons voir l'avancement chaque semaine.*

Sprint **S0** · jalon **J0** · 2 pts · statut **En cours** · dépend de : US-01

Critères d'acceptation :

- [ ] Tableau avec les colonnes À faire, En cours, En revue, Terminé ; champs Sprint, Points, Epic
- [ ] Toutes les stories créées en issues, avec jalons et dépendances
- [ ] Tableau partagé en lecture avec l'équipe des professeurs
- [ ] Premier instantané hebdomadaire dans `docs/feuille-de-route/hebdo/`

#### US-07 — Mettre le PRD à jour avec le périmètre du MVP

*En tant qu'équipe, nous voulons un PRD qui dit la même chose que l'architecture.*

Sprint **S2** · jalon **J1** · 1 pts · statut **À faire** · dépend de : aucune

Critères d'acceptation :

- [ ] E03 (e-mail) passe en « plus tard » ; OKR-3 mesuré sur l'interface
- [ ] Le flux temps réel (10 min) est décrit
- [ ] Changement noté dans le journal de revue

#### US-90 — Recette et démonstration aux clients pilotes

*En tant qu'équipe, nous voulons montrer un produit qui marche, en production, à de vrais gestionnaires.*

Sprint **S7** · jalon **J4** · 3 pts · statut **À faire** · dépend de : US-73, US-75, US-63, US-12

Critères d'acceptation :

- [ ] Scénario de démo écrit à partir de UJ-1 et répété en staging
- [ ] Comptes pilotes créés ; données de moins de 36 h le jour J
- [ ] Retours du pilote notés ; OKR-3 lancé (4 semaines d'usage)

### E01 — Fraîcheur des données

Les prix arrivent seuls et l'utilisateur voit de quand ils datent. *Source : PRD E01, CAP-1, OKR-1, AD-9.*

#### US-10 — Pipeline temps réel toutes les 10 minutes

*En tant que gestionnaire, je veux des prix du jour, pas d'hier.*

Sprint **S0** · jalon **J0** · 3 pts · statut **Terminé** · dépend de : aucune

Critères d'acceptation :

- [x] Le flux instantané est chargé toutes les 10 min avec les contrôles du chargeur
- [x] Charger deux fois le même flux ne change rien (`IGNORE`)
- [x] Le passage est sauté si une autre mise à jour tourne
- [x] Notification après 3 échecs de suite ; fichiers temporaires nettoyés

#### US-11 — Bandeau « données anciennes » au-delà de 36 h

*En tant que gestionnaire, je veux être prévenu quand les prix ne sont plus à jour, pour ne pas envoyer mes chauffeurs sur un faux prix.*

Sprint **S2** · jalon **J1** · 2 pts · statut **En cours** · dépend de : aucune

Critères d'acceptation :

- [ ] La date du dernier prix est affichée en haut de page (INV-9) — fait
- [ ] Si le dernier chargement réussi a plus de 36 h, un bandeau « Données du … » s'affiche avec un mot et un pictogramme (INV-8)
- [ ] Test avec une date simulée à 37 h

#### US-12 — Tâches planifiées dans Coolify

*En tant qu'équipe, nous voulons que le pipeline tourne sur le serveur, pas sur un Mac qui peut être éteint (risque R-1).*

Sprint **S5** · jalon **J3** · 2 pts · statut **À faire** · dépend de : US-72

Critères d'acceptation :

- [ ] Trois tâches en staging et en production : toutes les 10 min, 7 h, lundi 8 h (staging décalé à 9 h et le mardi)
- [ ] Journaux visibles dans Coolify ; verrou conservé
- [ ] Les tâches launchd du Mac sont désinstallées

### E02 — Recommandation fiable

Aucune station fermée ni prix douteux dans les recommandations, règles portées par la base. *Source : PRD E02, CAP-2, INV-2 à INV-4, AD-4.*

#### US-20 — Vue `v_prix_valide` : règles INV-2 à INV-4 dans la base

*En tant que gestionnaire, je veux que les stations fermées et les prix douteux n'apparaissent jamais.*

Sprint **S1** · jalon **J1** · 3 pts · statut **À faire** · dépend de : US-04

Critères d'acceptation :

- [ ] Migration `003_v_prix_valide.sql`, idempotente, précédée d'un `pg_dump`
- [ ] Exclut : prix de plus de 14 jours, hors 0,30–4,00 €, station en fermeture définitive commencée ou temporaire en cours
- [ ] Test sur jeu figé : les 26 stations actives marquées fermées n'apparaissent pas
- [ ] Résultats identiques au calcul actuel de `web/lib/donnees.ts` hors fermetures temporaires

#### US-21 — Le site lit la base avec le rôle `datacarbu_lecture`

*En tant qu'équipe, nous voulons qu'une faille du site ne puisse pas modifier la base.*

Sprint **S1** · jalon **J1** · 2 pts · statut **À faire** · dépend de : US-20

Critères d'acceptation :

- [ ] Migrations 001 et 002 appliquées en local
- [ ] `web/.env.local` utilise `datacarbu_lecture`
- [ ] Test : un `INSERT` avec ce rôle échoue

#### US-22 — API `/api/v1/stations` : par département ou autour d'une position

*En tant que gestionnaire, je veux les stations les moins chères près de mon dépôt.*

Sprint **S3** · jalon **J2** · 3 pts · statut **À faire** · dépend de : US-20

Critères d'acceptation :

- [ ] Paramètres : `carburant` et (`departement` ou `lat`, `lon`, `rayon_km` ≤ 50)
- [ ] Lit `v_prix_valide` ; trié par prix ; date de chaque prix
- [ ] 400 avec `{"erreur"}` sur paramètre invalide
- [ ] Tests des cas limites (rayon 0, coordonnées hors France, département inconnu)

#### US-23 — Agrégats quotidiens en base (`mv_prix_jour_departement`)

*En tant qu'équipe, nous voulons que l'historique soit calculé une fois, en base, pour que le site n'ait plus besoin de Flask.*

Sprint **S2** · jalon **J1** · 3 pts · statut **À faire** · dépend de : US-20

Critères d'acceptation :

- [ ] Vue matérialisée avec index unique, rafraîchie `CONCURRENTLY` après le chargement de 7 h
- [ ] Écart avec `synthese_lib` < 0,001 € sur les 90 derniers jours
- [ ] Rafraîchissement journalisé dans `chargement_log`

### E05 — Prévisions honnêtes

Prévision à 7 jours par script, XGBoost seulement s'il bat la référence. *Source : CAP-4, OKR-2, INV-5, AD-8, OQ-10.*

#### US-50 — Script `prevision.py` à la place du notebook

*En tant qu'équipe, nous voulons des prévisions recalculées par un script testable, pas par un notebook.*

Sprint **S2** · jalon **J1** · 3 pts · statut **À faire** · dépend de : US-04

Critères d'acceptation :

- [ ] Calcule la référence et ridge pour chaque carburant et zone ; écrit `prevision_prix` en une transaction
- [ ] Mêmes résultats que le notebook sur la dernière semaine
- [ ] Planifié le lundi à 8 h ; durée et mémoire journalisées

#### US-51 — Gate XGBoost (OQ-10)

*En tant que gestionnaire, je veux la prévision la plus juste, et rien de plus compliqué que nécessaire.*

Sprint **S2** · jalon **J1** · 3 pts · statut **À faire** · dépend de : US-50

Critères d'acceptation :

- [ ] xgboost épinglé ; backtest sur les mêmes fenêtres que ridge
- [ ] Retenu pour un carburant seulement s'il bat ridge et la référence
- [ ] Résultat chiffré consigné ; OQ-10 fermée dans l'architecture

#### US-52 — Conseil « maintenant ou attendre » honnête (INV-5)

*En tant que gestionnaire, je veux savoir s'il vaut la peine d'avancer ou de retarder les gros pleins.*

Sprint **S3** · jalon **J2** · 2 pts · statut **À faire** · dépend de : US-50

Critères d'acceptation :

- [ ] `/api/v1/previsions` renvoie `conseil` parmi `avancer`, `attendre`, `stable`
- [ ] « stable » si la variation prévue est inférieure à l'erreur de validation
- [ ] Tests aux bornes (variation = erreur, erreur absente)

### E06 — Interface du gestionnaire

Une page claire : prix, carte, tendances, conseil, conforme à la charte et aux maquettes. *Source : lots M3-M4, AD-2, INV-8, INV-9, charte.*

#### US-60 — Page Next.js : prix, carte de France, graphiques temps réel

*En tant que gestionnaire, je veux voir les prix, la carte et les tendances sur une seule page.*

Sprint **S0** · jalon **J0** · 5 pts · statut **Terminé** · dépend de : aucune

Critères d'acceptation :

- [x] Moyennes nationales par carburant et 10 stations les moins chères du département
- [x] Carte de ~9 300 stations colorées par prix, fiche au clic
- [x] Graphiques actualisés automatiquement ; heure de mise à jour affichée
- [x] Tests Vitest et build de production verts

#### US-61 — Retirer Flask : historique et prévisions lus en base

*En tant qu'équipe, nous voulons un seul contrat (la base) et un service de moins à déployer.*

Sprint **S4** · jalon **J2** · 5 pts · statut **À faire** · dépend de : US-23, US-52

Critères d'acceptation :

- [ ] Fiche ADR-011 (option A ou B) écrite et approuvée
- [ ] `/api/v1/historique` et `/api/v1/previsions` lisent la base ; graphiques identiques
- [ ] Passerelle Python et `app_flotte/` supprimés ; `lancer_app.sh` mis à jour

#### US-62 — « Autour de moi » : stations près de ma position

*En tant que gestionnaire en déplacement, je veux les stations les moins chères autour de moi.*

Sprint **S4** · jalon **J2** · 3 pts · statut **À faire** · dépend de : US-22, US-64

Critères d'acceptation :

- [ ] Bouton « Autour de moi » de 56 px ; rayon 5, 10 ou 20 km
- [ ] La position n'est ni stockée ni envoyée ailleurs qu'à notre API
- [ ] Refus de géolocalisation géré avec un message clair

#### US-63 — Conformité charte et accessibilité

*En tant que gestionnaire, je veux une page lisible en 5 secondes, au doigt, au soleil.*

Sprint **S4** · jalon **J2** · 2 pts · statut **À faire** · dépend de : US-64

Critères d'acceptation :

- [ ] Aucune couleur hors charte, ni ombre, ni rouge ou vert ; cibles ≥ 48 px
- [ ] États avec mot et pictogramme (INV-8) ; navigation au clavier
- [ ] Lighthouse accessibilité ≥ 95 sur la page d'accueil

#### US-64 — Maquettes validées de la page et de la connexion

*En tant qu'équipe, nous voulons une cible visuelle validée avant de coder l'interface finale.*

Sprint **S1** · jalon **J2** · 2 pts · statut **À faire** · dépend de : aucune

Critères d'acceptation :

- [ ] Maquettes dans `docs/maquettes/` : accueil (mobile et ordinateur), connexion, « Autour de moi »
- [ ] Validées par PR approuvée ; date et valideur notés
- [ ] Avis d'au moins un gestionnaire pilote noté

### E07 — Mise en ligne

plein-carbu.fr sur un VPS durci, staging et production, connexion, sauvegardes restaurées. *Source : lot M5, AD-5 à AD-7, ADR-002 à 004, ADR-009, runbook.*

#### US-70 — Acheter et sécuriser plein-carbu.fr

*En tant qu'équipe, nous voulons réserver le domaine tôt, avant qu'il soit pris.*

Sprint **S1** · jalon **J3** · 1 pts · statut **À faire** · dépend de : aucune

Critères d'acceptation :

- [ ] Domaine acheté chez OVHcloud ; 2FA sur le compte, deux administrateurs
- [ ] Protection contre le transfert, DNSSEC et renouvellement automatique activés

#### US-71 — VPS durci, Coolify, DNS et HTTPS

*En tant qu'équipe, nous voulons un serveur sûr avant d'y mettre quoi que ce soit.*

Sprint **S3** · jalon **J3** · 5 pts · statut **À faire** · dépend de : US-70

Critères d'acceptation :

- [ ] `durcir_debian.sh` appliqué ; `verifier_exposition.sh` conforme (22, 80, 443 seulement)
- [ ] Coolify sur `admin.plein-carbu.fr` en HTTPS avec 2FA ; inscriptions fermées
- [ ] Zone DNS conforme à `zone_plein-carbu.fr.md`, propagation vérifiée sur 3 résolveurs

#### US-72 — Base de production et migration

*En tant qu'équipe, nous voulons les données en ligne sans jamais exposer la base.*

Sprint **S5** · jalon **J3** · 3 pts · statut **À faire** · dépend de : US-71, US-21

Critères d'acceptation :

- [ ] PostgreSQL 18 dans Coolify, volume persistant, non public
- [ ] `migrer_base.sh` passé par tunnel SSH ; `verifier_base.sql` tout conforme
- [ ] Port 5432 fermé vu de l'extérieur

#### US-73 — Sauvegardes S3 et restauration testée

*En tant qu'équipe, nous voulons pouvoir tout reconstruire en moins d'une journée.*

Sprint **S5** · jalon **J3** · 2 pts · statut **À faire** · dépend de : US-72

Critères d'acceptation :

- [ ] Sauvegarde quotidienne vers un stockage S3 dans une autre ville
- [ ] Restauration dans une base jetable : `verifier_base.sql` conforme
- [ ] Ligne ajoutée dans `deploiement/JOURNAL_RESTAURATIONS.md`

#### US-74 — Déploiement continu : test → staging, prod → production

*En tant qu'équipe, nous voulons qu'une fusion déploie, sans geste manuel sur le serveur.*

Sprint **S4** · jalon **J3** · 3 pts · statut **À faire** · dépend de : US-02, US-71

Critères d'acceptation :

- [ ] GitHub App Coolify limitée au dépôt
- [ ] PR `dev` → `test` → déploiement de `staging.plein-carbu.fr` ; PR `test` → `prod` → `plein-carbu.fr`
- [ ] Secrets saisis dans Coolify uniquement ; retour arrière testé une fois

#### US-75 — Connexion par compte (Better Auth)

*En tant qu'équipe, nous voulons réserver le site aux gestionnaires pilotes.*

Sprint **S5** · jalon **J3** · 3 pts · statut **À faire** · dépend de : US-74, US-64

Critères d'acceptation :

- [ ] Pages et API protégées ; sans session, redirection vers la connexion
- [ ] Comptes créés par une commande d'administration ; pas d'inscription libre
- [ ] Sessions dans le schéma `auth` ; test d'accès refusé

### E08 — Assistant Mastra

Un assistant en lecture seule, vérifié, désactivable ; jamais sur le chemin critique. *Source : lot M6, AD-1, ADR-007, ADR-008, OQ-7.*

#### US-80 — Agent « conseiller » Mastra en lecture seule

*En tant que gestionnaire, je veux poser une question en français sur les prix de mon secteur.*

Sprint **S6** · jalon **J4** · 5 pts · statut **À faire** · dépend de : US-61, US-75

Critères d'acceptation :

- [ ] 4 outils en lecture seule (stations, prix, historique, prévisions) ; aucun SQL libre
- [ ] `ASSISTANT_ACTIF=false` retire l'assistant sans casser la page
- [ ] Clé Groq dans Coolify uniquement

#### US-81 — Vérification des nombres et réponse sans IA

*En tant que gestionnaire, je veux des chiffres justes, même si l'IA se trompe.*

Sprint **S6** · jalon **J4** · 3 pts · statut **À faire** · dépend de : US-80

Critères d'acceptation :

- [ ] Chaque nombre de la réponse est retrouvé dans les données des outils, sinon réponse sans IA
- [ ] Quota : 25 questions par jour en production, 10 en staging
- [ ] Entrées de l'utilisateur traitées comme des données, jamais comme des consignes (injection)

#### US-82 — Gate de 20 questions (OQ-7)

*En tant qu'équipe, nous voulons une preuve avant de montrer l'assistant aux clients.*

Sprint **S6** · jalon **J4** · 2 pts · statut **À faire** · dépend de : US-81

Critères d'acceptation :

- [ ] 20 questions de référence avec réponses attendues
- [ ] Au moins 18 correctes ; résultat consigné ; OQ-7 fermée
- [ ] Sinon : assistant désactivé pour la démo

### E04 — Référentiel géographique (hors MVP)

Rattacher les 9 stations sans commune et géocoder les 69 sans coordonnées. Après la démo, sauf besoin du pilote. *Source : PRD E04.*

#### US-40 — Rattacher les communes et géocoder les stations

*En tant que gestionnaire, je veux que toutes les stations soient sur la carte et dans leur commune.*

Sprint **—** · jalon **hors MVP** · 3 pts · statut **À faire** · dépend de : aucune

Critères d'acceptation :

- [ ] API Géo pour les 9 stations sans commune ; API Adresse avec cache pour les 69 sans coordonnées
- [ ] 0 station sans commune ni coordonnées, hors adresses introuvables listées

## Risques

| Id | Type | Risque | Probabilité | Impact | Réponse prévue |
|---|---|---|---|---|---|
| R-1 | Technique | Tant que le site tourne sur un Mac, un Mac éteint arrête le pipeline et le site | Forte | Fort | Mise en ligne avancée (US-71 en S3) ; bandeau de fraîcheur (US-11) ; tâches dans Coolify (US-12) |
| R-2 | Technique | Le flux officiel change de format ou tombe | Moyenne | Fort | Tests sur fichier figé (US-04) ; seuils de rejet ; dernière donnée conservée ; fichier annuel en repli |
| R-3 | Technique | XGBoost ne bat pas la référence | Moyenne | Faible | Gate US-51 : on garde ridge ou la référence ; INV-5 affiche « stable » |
| R-4 | Technique | L'offre gratuite de Groq est limitée ou insuffisante | Moyenne | Moyen | Assistant en dernier lot, hors chemin critique, désactivable ; gate US-82 |
| R-5 | Technique | 8 Go de mémoire saturés (prévisions 2,1 Go, Flask, deux environnements) | Moyenne | Moyen | Retrait de Flask (US-61) ; limites Docker ; tâches jamais simultanées ; mesure en S5 |
| R-6 | Technique | Fuite d'un secret (base, Groq, OVH) | Faible | Fort | gitleaks en local et en CI ; règle n° 1 de CLAUDE.md ; révocation immédiate puis nettoyage |
| R-7 | Délai | Pause de fin d'année : élan perdu entre S0 et S1 | Forte | Moyen | J0 bouclé avant le 18/12 ; S1 commence par une revue du tableau |
| R-8 | Délai | Délais externes : commande du VPS, propagation DNS, certificats | Moyenne | Moyen | Domaine acheté dès S1 (US-70) ; serveur en S3, deux sprints avant J3 |
| R-9 | Délai | Aucun gestionnaire pilote trouvé pour la démo (OQ-1) | Moyenne | Fort | Contacter 3 gestionnaires dès S1 ; démo devant les professeurs en repli ; maquettes montrées tôt (US-64) |
| R-10 | Délai | Sprint S4 chargé (13 points) juste avant la mise en ligne | Moyenne | Moyen | US-74 peut glisser en S5 (10 points) sans retarder J3 ; l'assistant (E08) est le premier coupé si J3 glisse |
| R-11 | Équipe | Un membre indisponible ou qui quitte le projet | Moyenne | Fort | Revue croisée obligatoire (2 personnes connaissent chaque partie) ; comptes OVH et GitHub à 2 administrateurs ; runbook |
| R-12 | Équipe | Code d'agent IA non compris ou conventions réinventées | Forte | Moyen | CLAUDE.md ; petites PR ; tests obligatoires ; l'auteur humain explique la PR en revue |
| R-13 | Équipe | Goulot de revue : les PR attendent | Moyenne | Moyen | Créneau de revue quotidien ; au plus 2 PR « En revue » par personne |

## Rituel hebdomadaire (le tableau vit)

| Quand | Quoi | Trace |
|---|---|---|
| Lundi matin, 30 min | Revue du sprint écoulé, démo de ce qui est **Terminé**, choix des stories du sprint | Champ « Sprint » des cartes |
| Chaque jour | Déplacer sa carte ; au plus 2 cartes « En cours » et 2 « En revue » par personne | Tableau |
| Vendredi | Instantané `feuille_de_route.py hebdo`, vélocité, risques relus | `hebdo/AAAA-Sxx.md` (PR) |
| Fin de sprint | Relire CLAUDE.md et les risques ; ajuster le plan dans le JSON | PR sur `feuille_de_route.json` |

Règles des colonnes : **En cours** = une branche existe ; **En revue** = une PR est ouverte ; **Terminé** = la définition
de « terminé » de CLAUDE.md est remplie (PR fusionnée et vérifiée en staging).
