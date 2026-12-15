# Journal de revue : ce que l'IA a proposé, ce qui a été modifié, et pourquoi

**Date :** 15 décembre 2026 · **Outil :** BMAD Method v7.2.1, installé dans le projet · **Agents utilisés :** analyste (Mary) pour le brainstorming et le product brief, chef de produit (John) pour le PRD.

## Comment lire ce dossier

| Étape | Proposition de l'IA (figée, non modifiée) | Version relue | Contrôle |
|---|---|---|---|
| Brainstorming | [ideas.md](brainstorm-datacarbu-flotte/ideas.md) (95 idées), [brainstorm.html](brainstorm-datacarbu-flotte/brainstorm.html) | [Document d'intention](brainstorm-datacarbu-flotte/brainstorm-datacarbu-flotte.md) | Convergence : regroupement par affinité, puis MoSCoW |
| Product brief | [brief proposition IA](1-proposition-ia/brief-datacarbu.proposition-ia.md) | [brief relu](2-version-revue/brief-datacarbu.md) | 16 modifications (B-1 à B-16) |
| PRD | [PRD proposition IA](1-proposition-ia/prd-datacarbu.proposition-ia.md) | [PRD relu](2-version-revue/prd-datacarbu.md) | 17 modifications (P-1 à P-17) ; `spec_lint.py` |
| Architecture | [architecture proposition IA](1-proposition-ia/architecture.proposition-ia.md) | [ARCHITECTURE.md](../docs/architecture/ARCHITECTURE.md) (v2, MVP) ; [v1 archivée](../docs/architecture/archive-v1-flask/ARCHITECTURE.v1-flask.md) | 15 modifications (A-1 à A-15), 8 corrections de ma propre version (A-16 à A-23), passage au MVP décidé par l'équipe (A-24 à A-31), puis fiches de décision des technologies (A-32 à A-39, [ADR-001 à ADR-010](../docs/architecture/decisions/README.md)) ; configuration PostgreSQL et réseau vérifiées ; mémoire mesurée |

**Qui a relu ?** La relecture a été faite par Claude, la même IA, mais en confrontant chaque affirmation au code et à la base DataCarbu (requêtes du 15/12/2026). Ce n'est pas une relecture humaine. La dernière colonne de chaque tableau est à cocher par un membre de l'équipe après vérification. Les deux documents restent au statut `draft` tant qu'aucun gestionnaire de flotte réel n'a été interrogé (Q-1 / OQ-1).

**Comment les documents ont été produits.**
- **Brainstorming** : mode « Idéer pour moi », l'IA génère seule les idées, sans participant humain.
- **Brief et PRD** : mode « rapide » du moteur `bmad-facilitate`, qui rédige d'un bloc et marque les suppositions `[ASSUMPTION]`.
- Ces modes ont été choisis parce qu'aucun utilisateur n'était disponible pour répondre aux questions. C'est la principale limite de l'exercice : en usage normal, BMAD pose les questions une par une et c'est l'utilisateur qui décide.

## Brainstorming

| Id | Constat | Ce qui a été fait |
|---|---|---|
| S-1 | 100 % des idées viennent de l'IA (mode autonome). | Signalé dans la page souvenir et dans le document d'intention ; la décision « interroger un gestionnaire réel » a été ajoutée. |
| S-2 | 95 idées au lieu de « plus de 100 » visées par la méthode. Plusieurs se recoupent, par exemple « alerte rupture » et « notification de fermeture ». | Conservées telles quelles : le journal ne se modifie pas. Le regroupement en 5 thèmes absorbe les doublons. |
| S-3 | Une idée contredit nos propres analyses : « prédire le meilleur jour de la semaine ». Le notebook montre que le jour de la semaine n'a presque aucun effet. | Écartée à la convergence ; non reprise dans le brief. |

## Product brief : 16 modifications

| Id | Section | Proposition de l'IA | Modification | Pourquoi (preuve) | Validé équipe |
|---|---|---|---|---|---|
| B-1 | Résumé, problème | « les 15 000 stations françaises » | « environ 9 400 stations actives » | 15 031 stations en base, mais 9 388 ont publié un prix depuis 14 jours (requête sur `prix_carburant`). | ☐ |
| B-2 | Résumé | « Une flotte type **économise** environ 3 300 € par an » | « économie **possible** d'environ 3 300 €/an, soit environ 3,5 % du budget, estimation à confirmer » | C'est une simulation : 20 utilitaires, 30 000 km/an, 8 L/100 km, 80 % des pleins conformes (notebook, cellule 24). Rien n'a été mesuré sur une flotte réelle. | ☐ |
| B-3 | Problème | « Le carburant représente 25 à 30 % du coût total d'un véhicule » | Supprimé | Chiffre non sourcé, que l'IA a elle-même marqué comme supposition. Le modèle BMAD interdit d'inventer une métrique. | ☐ |
| B-4 | Problème | « le gazole coûte **en moyenne** 15 centimes de plus » sur autoroute | « environ 15 c€/L : écart **médian**, significatif » | Le rapport statistique mesure un décalage médian (Hodges-Lehmann) avec le test de Mann-Whitney, pas une moyenne. | ☐ |
| B-5 | Problème, différence | « Les comparateurs n'ont aucune prévision et aucun suivi » | Marqué [À VÉRIFIER] et question Q-3 | Aucune recherche sur la concurrence n'a été faite ; les outils des cartes carburant n'ont pas été étudiés. | ☐ |
| B-6 | Solution | Le conseil « acheter maintenant ou attendre » est mis en avant | Le levier principal devient **où** faire le plein ; le **moment** n'est conseillé que si la variation prévue dépasse l'erreur du modèle | Notebook, cellule 22 : « où faire le plein compte bien plus que quand » ; jour de la semaine « quasi sans effet ». | ☐ |
| B-7 | Solution, périmètre | Alertes de prix au-dessus d'un seuil, envoyées au gestionnaire | Retirées ; remplacées par une alerte de chargement, destinée à l'équipe | Absentes des priorités Must et Should du brainstorming ; risque de trop d'alertes (idée « pire » n° 7). | ☐ |
| B-8 | Différence | « Accessible, conforme aux bonnes pratiques d'accessibilité » | Retiré des arguments ; devient une règle testable dans le PRD (INV-8) | Aucun audit d'accessibilité n'a été fait : affirmation non prouvée. | ☐ |
| B-9 | Différence | « Erreur de 2,18 c€/L contre 2,50 », sans nuance | Ajouté : le modèle n'est pas retenu pour l'E85 et le GPLc ; le conseil n'est donné qu'au-delà de l'erreur | Table `prevision_prix` : modèle « Référence » retenu pour l'E85 et le GPLc ; erreur gazole de 4,06 c€/L. | ☐ |
| B-10 | Utilisateurs | « PME de 20 à 200 véhicules » ; « les chauffeurs reçoivent la consigne » | Persona marqué non validé (Q-1, Q-2) ; chauffeurs non utilisateurs directs en v1 | Taille de flotte inventée ; aucun canal vers les chauffeurs n'est prévu en v1. | ☐ |
| B-11 | Critères de succès | « 10 % d'économie après 3 mois » | Supprimé | Incohérent avec notre propre simulation (environ 3,5 %), et impossible à mesurer sans données sur les pleins réels. | ☐ |
| B-12 | Critères de succès | « 80 % des pleins en station recommandée » ; « consultation 4 jours sur 5 » | Remplacés par des critères mesurables (fiabilité, fraîcheur, prévision) ; objectifs d'usage à fixer avec le pilote | Aucune donnée de pleins et aucune mesure d'usage n'existent : critères invérifiables. | ☐ |
| B-13 | Périmètre | v1 sans Git, sans tests et sans fiabilité de la consigne ; rapport mensuel PDF inclus | Git, tests et fiabilité placés en tête ; rapport mensuel reporté après le pilote | Le fil rouge du brainstorming, « la confiance », et ses quatre priorités Must avaient disparu du brief. | ☐ |
| B-14 | Solution, périmètre | Calculateur d'économie et règle « 14 jours, 0,3-4 € » présentés comme à construire | Marqués « existe déjà » | Code : [donnees.py:203](../etl/app_flotte/donnees.py#L203) et calculateur dans [index.html](../etl/app_flotte/templates/index.html). L'IA n'avait pas lu le code. | ☐ |
| B-15 | Vision | « Référence du pilotage carburant pour les flottes françaises… recharge électrique » | Recentrée sur les prochaines étapes, conditionnées au pilote | Promesse sans appui ; le modèle demande une vision « inspirante et fondée ». | ☐ |
| B-16 | Ajout | Pas de questions ouvertes | Tableau Q-1 à Q-4, avec responsable et échéance | Le guide BMAD demande de différer chaque point ouvert avec un responsable. | ☐ |

## PRD : 17 modifications

| Id | Section | Proposition de l'IA | Modification | Pourquoi (preuve) | Validé équipe |
|---|---|---|---|---|---|
| P-1 | Invariants | Rédigés en anglais (« The loader shall… ») dans un document en français | Réécrits en français : « SI …, ALORS … doit … » | Cohérence de langue pour l'équipe. Conséquence : `spec_lint.py` émet 9 avertissements, car il ne reconnaît que « shall ». Avertissement consultatif, choix assumé. | ☐ |
| P-2 | OKR | OKR-1 : « part des stations recommandées récentes et non fermées », 95 / 99 / 100 % | Supprimé comme OKR ; devient l'invariant INV-4 | C'est une règle binaire : on recommande ou non une station fermée. Le modèle BMAD place les règles binaires dans les invariants. | ☐ |
| P-3 | OKR, problème | « Aujourd'hui : inconnu » | Mesuré : 26 stations actives sont fermées définitivement, 1 temporairement ; l'automatisation n'existe que depuis le 15/12 | Requêtes sur `fermeture` et `prix_carburant`. | ☐ |
| P-4 | OKR | Prévision : Passable « ≤ référence », Bon « −10 % », Excellent « −20 % » | Passable : gain ≥ 0 **par carburant retenu** ; Bon : gain global ≥ 13 % ; Excellent : ≥ 20 % | Le gain actuel est déjà de −13 % : Passable et Bon étaient déjà atteints. La moyenne globale masque le gazole (4,06 c€/L). | ☐ |
| P-5 | OKR | Taux d'ouverture des e-mails, 50 / 70 / 90 % | Remplacé par l'usage déclaré par le gestionnaire pilote lors d'un entretien | Mesurer l'ouverture exige un traceur, contraire à la vie privée ; un pourcentage n'a pas de sens avec un seul utilisateur. | ☐ |
| P-6 | OKR | « Économie estimée affichée », 2 000 / 3 300 / 5 000 € | Supprimé ; question OQ-4 (économie réelle) | Cet indicateur mesure ce que l'utilisateur saisit dans le calculateur, pas un changement réel. Le modèle BMAD refuse les indicateurs de « production ». | ☐ |
| P-7 | Carte des epics | E04 « Prévision utile » : afficher le conseil de moment selon l'erreur du modèle | Supprimé ; règle conservée en invariant INV-5, « ne doit pas changer » | Déjà réalisé : [app.js:236-241](../etl/app_flotte/static/app.js#L236-L241) compare la variation prévue à l'erreur du modèle. | ☐ |
| P-8 | Carte des epics | E01 regroupe Git, tests, API Géo/Adresse et alerte de chargement | Découpé : Git et tests deviennent un préalable ; l'alerte forme E01 ; les API forment E04 | Règle du modèle BMAD : un epic décrit avec « et » entre deux choses indépendantes en fait deux. | ☐ |
| P-9 | Risques | « Mac éteint », avec pour parade « l'alerte de E01 » | Le contrôle doit être **externe** (risque R-1) | Incohérent : l'alerte partirait du même Mac, éteint. | ☐ |
| P-10 | Invariants | « The app shall respect the DataCarbu graphic charter » | INV-8 : un état s'affiche avec un mot et un pictogramme ; INV-9 : date des données visible | L'invariant d'origine n'était pas vérifiable par oui ou par non. | ☐ |
| P-11 | Invariants | Pas de règle sur les stations fermées ni sur les migrations | Ajout de INV-4 (stations fermées) et INV-7 (sauvegarde avant migration) | 26 stations concernées ; la migration du 15/12 a été faite après une sauvegarde, et cette pratique doit devenir une règle. | ☐ |
| P-12 | Noms partagés | Pas de « Rupture » ni de « Département du dépôt » ; « Consigne » stockée dans une table « à créer » | Noms ajoutés ; « Consigne » calculée à la demande ; états de fermeture vérifiés (`T`/`D`) | La table `rupture` existe et sert à l'application ; aucun besoin de stocker la consigne n'a été identifié. | ☐ |
| P-13 | Interfaces externes | Brent : « source du notebook » | FRED (Réserve fédérale de Saint-Louis) ; schéma des flux ajouté | [synthese_lib.py:119-127](../etl/synthese_lib.py#L119-L127). | ☐ |
| P-14 | Parcours | Persona nommée « Claire, gestionnaire de flotte » | « Gestionnaire pilote », déroulé à confirmer | Personne inventée : elle donnerait l'illusion d'un utilisateur rencontré. | ☐ |
| P-15 | E03 | « Un e-mail reçu chaque matin à 7 h 30 » | « Après le chargement quotidien » | Le chargement démarre à 7 h et sa durée varie ; l'heure dépend aussi de l'hébergement (OQ-3). | ☐ |
| P-16 | Carte des epics | Premier epic : E01, choisi par l'IA | E02 proposé (stations fermées), **à confirmer par l'équipe** | Défaut mesuré (26 stations), changement petit, idéal pour le pilote OpenSpec. Selon BMAD, ce choix revient à l'utilisateur. | ☐ |
| P-17 | Périmètre, risques | Pas de règle sur les données personnelles de l'e-mail | « Jamais de traceur d'e-mail » ; risque R-4 sur l'adresse du gestionnaire | Une adresse e-mail est une donnée personnelle (RGPD). | ☐ |

## Ce que l'IA a bien fait (conservé sans changement)

- La structure imposée par les modèles : OKR à trois niveaux, invariants, noms partagés, matrice des capacités, questions ouvertes. Elle a obligé à se poser les bonnes questions.
- Le marquage `[ASSUMPTION]` sur une partie de ses suppositions. Il en manquait toutefois : les erreurs les plus graves n'étaient **pas** marquées et se présentaient comme des faits (B-1, B-2, B-4, B-14, P-4, P-7).
- Le « jamais » du périmètre (application grand public, données des chauffeurs), l'idempotence du chargement comme règle, et la gestion du risque de changement des API par repli sur le flux XML.

## Architecture : 15 modifications, 8 corrections, le MVP, puis les fiches de décision

**Agent :** architecte (Winston), modèle `arch-spine`. **Proposition figée :** [architecture.proposition-ia.md](1-proposition-ia/architecture.proposition-ia.md). **Version relue :** [docs/architecture/ARCHITECTURE.md](../docs/architecture/ARCHITECTURE.md) et son [schéma](../docs/architecture/architecture.svg). Même méthode que pour le brief et le PRD : premier jet en mode rapide, puis relecture qui confronte chaque affirmation au code, à la configuration de PostgreSQL et au réseau du Mac.

| Id | Section | Proposition de l'IA | Modification | Pourquoi (preuve) | Validé équipe |
|---|---|---|---|---|---|
| A-1 | Base | « PostgreSQL, déjà locale et non exposée » | Écart signalé : `listen_addresses = '*'`, port 5433 ouvert sur tout le réseau, pare-feu macOS désactivé, SSL désactivé ; décision AD-2 | Vérifié : `SHOW listen_addresses`, `netstat`, `socketfilterfw`. Seul `pg_hba` limite l'accès à 127.0.0.1. | ☐ |
| A-2 | API | Réécrire l'API en FastAPI | Garder Flask ; versionner sous `/api/v1` (AD-1, AD-12) | 6 routes JSON existent et fonctionnent ; une réécriture n'apporte rien à un seul utilisateur. Le principe de l'agent lui-même : « ne pas sortir d'outillage que le besoin ne justifie pas ». | ☐ |
| A-3 | Tâches | Celery + Redis | cron dans un conteneur worker (AD-5) | Un chargement par jour et un calcul par semaine : une file de messages ajoute deux composants à exploiter, sans besoin. | ☐ |
| A-4 | Hébergement | AWS (EC2 + RDS), CloudWatch | Un VPS en France avec Docker Compose ; tableau des options ; hébergeur à choisir (OQ-3) | 1,5 Go de données, un utilisateur. Données publiques, mais la simplicité et le coût priment. | ☐ |
| A-5 | Assistant IA | Agent « text-to-SQL » qui interroge directement la base | Interdit : outils en lecture seule via `donnees.py`, aucun SQL généré (AD-7) | Un SQL généré par un modèle de langage peut être détourné par injection et contourne les règles INV-2 à INV-5. | ☐ |
| A-6 | Modèle de langage | « GPT-4o ou Claude, selon le coût » | Modèle en configuration ; `claude-opus-5-5` par défaut ; choix final après mesure (OQ-7) | Le nom du modèle ne doit pas être écrit en dur ; modèle et prix vérifiés dans la documentation de l'API Claude au 15/12/2026. | ☐ |
| A-7 | Modèle de langage | Aucun plafond, aucun repli | 50 appels par jour, limite de dépense, repli sur un gabarit fixe, journal des coûts (AD-8) | Le modèle BMAD exige des plafonds de coût et un repli sans IA pour tout composant probabiliste. | ☐ |
| A-8 | Modèle de langage | Le modèle de langage « rédige l'e-mail » sans garde-fou | Le code calcule tous les chiffres ; un texte qui contient un nombre absent des données est rejeté ; gate de 20 consignes (AD-7, AD-8) | Risque de chiffre inventé : c'est l'erreur déjà observée dans le brief (B-1, B-2). | ☐ |
| A-9 | Modèle de langage | Présenté comme acquis | Marqué « option » : le PRD n'exige pas de modèle de langage ; question OQ-6 | Le PRD relu ne contient aucune fonction de modèle de langage ; l'ajouter est une décision produit. | ☐ |
| A-10 | Agents IA | « Les agents IA » appellent l'API, sans précision | Distinction entre les agents de développement (hors production, Git seulement, AD-10) et l'assistant en production (AD-7) ; flux 15 et 17 | Le terme recouvrait deux choses aux risques opposés. | ☐ |
| A-11 | Prévisions | « Notebook exécuté chaque semaine », conservé | Passage à un script `prevision.py` (AD-6) | Un notebook en production est difficile à tester et à relire. | ☐ |
| A-12 | Stack | Python 3.12, PostgreSQL 16, « latest » | Versions relevées dans le projet : Python 3.14.3, PostgreSQL 18.3, Flask 3.1.3, etc. ; « à vérifier » pour les nouveaux composants | Versions inventées : le modèle BMAD exige des versions vérifiées. | ☐ |
| A-13 | Ensemble | Aucune distinction entre l'existant et le futur | Tableau « État actuel et écarts » ; chaque boîte du schéma indique « Existe » ou « À construire » | Un développeur qui reprend le projet doit savoir ce qui tourne déjà. | ☐ |
| A-14 | Exposition | Pas de vue de ce qui est exposé | Schéma en zones, tableau des 17 flux avec le sens réseau ; un seul point d'entrée, le port 443 (AD-3), avec authentification (AD-4) | Demandé explicitement. | ☐ |
| A-15 | Opérations | « Sauvegardes RDS automatiques » | `pg_dump` quotidien chiffré hors serveur, 30 jours, restauration testée ; surveillance **externe** de la fraîcheur (AD-9, AD-11) | Suit le changement d'hébergement ; la surveillance externe répond au risque R-1 du PRD. | ☐ |

Après relecture, deux erreurs de ma propre version ont été corrigées : « 7 routes JSON » au lieu de 6, et une table « fichier source » inexistante dans le diagramme des données. Elles montrent qu'une version corrigée doit elle aussi être revérifiée.

### Deuxième relecture : défauts de ma propre version (A-16 à A-23)

À la question « es-tu bien sûr de cette architecture ? », j'ai relu ma version corrigée. J'y ai trouvé 8 défauts qui ne venaient pas de la proposition de l'IA, mais de ma propre relecture. La colonne « Version relue précédente » cite donc ma version, pas le premier jet. Le point A-18 a été tranché par une mesure faite le 15/12/2026 sur le Mac, avec les vraies données.

| Id | Section | Version relue précédente | Modification | Pourquoi (preuve) | Validé équipe |
|---|---|---|---|---|---|
| A-16 | Exécution | Cache de l'historique non mentionné | Volume Docker partagé entre le worker et l'application pour `etl/synthese/cache/` (AD-13) | L'application lit ≈ 103 Mo de fichiers `.pkl` que la tâche quotidienne reconstruit ; dans deux conteneurs séparés, l'application aurait lu un cache vide ou périmé. | ☐ |
| A-17 | Exécution | « gunicorn », sans réglage | `--workers 1 --threads 4` ; plusieurs processus seulement après avoir sorti les calculs de l'application (AD-13) | `donnees.py` garde les données en mémoire et les recalcule dans un fil de fond : chaque processus en aurait sa propre copie. | ☐ |
| A-18 | Dimensionnement | Aucune taille de serveur | 8 Go de mémoire, 2 processeurs virtuels, 40 Go de disque ; deux tâches jamais simultanées (AD-14) | Mesuré : prévisions ≈ 2,1 Go en 30 s ; reconstruction du cache ≈ 1,7 Go en 31 s ; application ≈ 0,3 Go ; PostgreSQL au repos ≈ 0,1 Go. Pire cas ≈ 3,5 Go. Mesure faite sous macOS, à refaire sur le VPS. | ☐ |
| A-19 | Exécution | Heure du serveur non précisée | `TZ=Europe/Paris` dans tous les conteneurs (AD-13) | Les conteneurs sont en UTC par défaut : le chargement de 7 h et la lecture des dates du flux officiel auraient été décalés. | ☐ |
| A-20 | Exposition | SSH « limité aux adresses de l'équipe » | SSH par clé uniquement, `root` et mot de passe désactivés, fail2ban ; VPN si l'équipe en dispose un jour (AD-3, flux 16, schéma) | L'équipe n'a pas d'adresse IP fixe : le filtre par adresse aurait été inapplicable. | ☐ |
| A-21 | Modèle de langage | « Hébergé en France », sans réserve | L'API Claude traite les requêtes hors de France ; seules des données publiques y partent ; règle à revoir si des données de flotte entrent en base (AD-7) | Contradiction entre « données en France » et l'usage de l'API ; c'est la règle « aucune donnée personnelle », pas l'hébergement, qui protège. | ☐ |
| A-22 | Modèle de langage | « Tout nombre du texte doit apparaître dans les données » | Le code fournit les valeurs déjà mises en forme (prix, dates, nombres de stations) ; toute suite de chiffres absente de cette liste fait rejeter le texte ; pas de nombre en toutes lettres (AD-7) | Le contrôle d'origine aurait rejeté des textes justes (une date, « 3 stations ») ou laissé passer « deux stations ». | ☐ |
| A-23 | Hébergement | Un seul VPS, sans le dire | Point unique de panne écrit comme compromis accepté ; reconstruction depuis la sauvegarde en moins d'une journée, à vérifier (AD-5, opérations) | Un choix d'architecture doit être assumé par écrit, pas découvert lors de la première panne. | ☐ |

### Passage au MVP : décision de l'équipe (A-24 à A-31)

Cette fois, ce n'est pas une correction de l'IA par l'IA : **la décision vient de l'équipe**. Le 15/12/2026, elle a proposé une interface simple et utile, la base de données, Node en backend avec React, Next.js et Express, un modèle XGBoost, et pas de serveur d'e-mail : « on veut un MVP ». Claude a repris cette proposition avec le même esprit critique, a gardé l'essentiel et a signalé trois ajustements (A-26, A-27, A-28). La version 1 est archivée : [ARCHITECTURE.v1-flask.md](../docs/architecture/archive-v1-flask/ARCHITECTURE.v1-flask.md).

| Id | Sujet | Version 1 | Version 2 (MVP) | Qui décide, et pourquoi | Validé équipe |
|---|---|---|---|---|---|
| A-24 | Périmètre | E-mail du matin, assistant IA, surveillance externe | Interface et API seulement ; le reste est reporté (AD-1) | **Équipe** : valider d'abord l'utilité de la recommandation. Conséquence : l'epic E03 du PRD sort du MVP, et le PRD doit être mis à jour. | ☐ |
| A-25 | Interface et API | Flask existant, sans réécriture | Next.js (React, TypeScript) dans `web/` ; Flask retiré quand Next.js fait au moins autant (AD-2) | **Équipe** : elle maîtrise mieux JavaScript. Coût vérifié : l'application actuelle fait environ 900 lignes, la réécriture est raisonnable. | ☐ |
| A-26 | Express | — | Non retenu par défaut : Next.js sert déjà l'API. Question ouverte OQ-9 | **Ajustement de Claude** : un second serveur Node n'ajoute aucune fonction au MVP. L'équipe tranche. | ☐ |
| A-27 | Prévisions | Ridge, retenu s'il bat la référence | XGBoost ajouté comme **candidat** ; retenu seulement s'il bat ridge et la référence au backtest ; gate avant mise en service (AD-8, OQ-10) | **Équipe** pour XGBoost ; **Claude** pour le garde-fou. XGBoost n'a pas encore été testé sur nos données, et un modèle plus complexe ne bat pas forcément ridge sur des séries courtes. | ☐ |
| A-28 | Langages | Tout en Python | Python écrit dans la base, Next.js ne fait que la lire ; la base est le seul contrat (AD-3) | **Ajustement de Claude** : XGBoost et le chargeur restent en Python (XGBoost n'existe pas sérieusement en Node). Sans règle claire, on aurait eu une API interne de plus entre les deux langages. | ☐ |
| A-29 | Règles métier | En Python (`donnees.py`), avec un cache `.pkl` de 103 Mo calculé par pandas | Vues SQL `v_prix_valide` et `mv_prix_jour_departement` ; test d'égalité avec le code Python avant le retrait de Flask (AD-4) | **Claude** : sinon, les règles INV-2 à INV-4 auraient été écrites deux fois, en Python et en TypeScript. Cela supprime aussi le cache partagé et la contrainte « un seul processus » de la version 1. | ☐ |
| A-30 | Fraîcheur | Surveillance externe avec alerte à 36 h | Date en haut de chaque page et bandeau à 36 h ; surveillance externe reportée (AD-9) | **Équipe** (pas de service annexe). **Limite écrite par Claude** : si le serveur est arrêté, personne n'est prévenu. | ☐ |
| A-31 | Dimensionnement | 8 Go, d'après des mesures faites sur la version Python | 8 Go conservés tant que la version MVP n'est pas mesurée ; 4 Go possibles si le pic total mesuré reste sous 2,5 Go (AD-14) | **Claude** : les mesures du 15/12/2026 portent sur l'ancien code. Les nouvelles briques (Next.js, vue matérialisée, XGBoost) ne sont pas mesurées. | ☐ |

### Fiches de décision des technologies (A-32 à A-37)

**Ce qui a déclenché ces changements.** L'entreprise impose quatre choix :
- PostgreSQL ;
- Mastra pour les agents et workflows d'IA ;
- Coolify ou Dokploy sur un VPS ;
- GitHub.

Les autres choix ont été faits par Claude dans les fiches [ADR-001 à ADR-010](../docs/architecture/decisions/README.md), après une recherche datée du 15/12/2026 (documentation officielle, registres npm et PyPI, comparatifs). Trois de ces contraintes contredisaient la version 2. Le tableau trace ce qui a changé.

| Id | Sujet | Version 2 (MVP) | Version 2.1 | Pourquoi | Validé équipe |
|---|---|---|---|---|---|
| A-32 | Assistant IA | Aucun modèle de langage en production | Agent Mastra en **dernier lot (M6)**, désactivable ; la page fonctionne sans lui (AD-1, ADR-007) | L'entreprise impose Mastra « pour les agents et les workflows d'IA » : elle attend donc un agent. Le placer après le cœur du MVP respecte la priorité de l'équipe. **À confirmer par l'équipe.** | ☐ |
| A-33 | Proxy HTTPS | Caddy, géré par nous | Proxy de Coolify (Traefik) ; filtrage au pare-feu **réseau** de l'hébergeur (AD-6, ADR-002) | Coolify, choisi plutôt que Dokploy (un seul serveur, sauvegardes intégrées, pas de fonctions payantes), fournit son proxy. Sa documentation prévient que Docker contourne le pare-feu local UFW. | ☐ |
| A-34 | Authentification | `basic_auth` au proxy | Better Auth dans l'application, comptes dans PostgreSQL, sans inscription libre ni e-mail (ADR-009) | L'agent doit savoir qui lui parle pour sa mémoire ; `basic_auth` ne donne ni compte par personne ni déconnexion. Auth.js écarté : sa version 5 n'est toujours pas la version stable sur npm. | ☐ |
| A-35 | Modèle de langage | — | API Claude, modèle en réglage ; Mistral en solution de rechange ; **pas d'Ollama en production** (ADR-008) | Sans carte graphique, un modèle local tourne à 2 à 15 jetons par seconde et prendrait toute la mémoire du serveur. Données envoyées : publiques seulement. | ☐ |
| A-36 | Hébergeur et domaine | « VPS en France », taille 8 Go | OVHcloud VPS-2 (4 vCPU, 8 Go, 75 Go), domaine `.fr` et stockage des sauvegardes chez OVHcloud (ADR-003, ADR-004) | Seul 8 Go en France au prix d'une entrée de gamme (≈ 7 à 8,50 € HT par mois). Hetzner (pas de centre en France) et Infomaniak (Suisse) écartés. Gandi écarté pour son prix de renouvellement (28,78 € TTC contre 7,79 € HT). **Disponibilité du nom non vérifiée.** | ☐ |
| A-37 | Express, dépôts | OQ-9 ouverte ; dépôt Git sans précision | Express refusé (ADR-005) ; **un seul dépôt GitHub privé** (ADR-010) | Mastra est en TypeScript : l'API dans Next.js permet aux outils de l'agent d'appeler les mêmes fonctions sans HTTP. Un seul dépôt garde une migration SQL et le code qui la lit dans la même pull request. | ☐ |

**Limites de ces fiches :**
- Les prix viennent de comparatifs qui divergent entre eux. Ils sont à confirmer à la commande.
- Les mesures de mémoire de Coolify et de Dokploy viennent de tiers.
- Aucun de ces outils n'a encore été installé ni testé sur nos données.
- La recherche a été faite par Claude : aucun membre de l'équipe n'a comparé les offres.


### Changement de fournisseur du modèle de langage (A-38)

| Id | Sujet | Version précédente | Nouvelle version | Qui décide, et pourquoi | Validé équipe |
|---|---|---|---|---|---|
| A-38 | Modèle de langage de l'assistant | API Claude, `claude-opus-5-5` par défaut, ≈ 15 $ par mois plafonnés à 30 $ | **Groq, offre gratuite**, modèle gpt-oss-120b ; 25 questions par jour au maximum ; réponse sans IA si le quota est dépassé (ADR-008) | **Équipe** : l'assistant doit être gratuit. **Vérification de Claude :** l'équipe avait d'abord écrit « Grok » (xAI), dont l'API n'est plus gratuite selon les sources les plus récentes ; il s'agissait de **Groq**, qui a bien une offre gratuite sans carte bancaire. **Limites écrites dans la fiche :** quotas sans garantie, peut-être réduits le 14/12/2026 (non confirmé) ; qualité d'un modèle ouvert à prouver par le gate de 20 questions ; société américaine, données publiques seulement. | ☐ |

### Nom de domaine et mise en place (A-39)

| Id | Sujet | Version précédente | Nouvelle version | Qui décide, et pourquoi | Validé équipe |
|---|---|---|---|---|---|
| A-39 | Domaine, système, sous-domaines | `datacarbu.fr` (non vérifié) ; `app.`, `preprod.`, `deploiement.` ; Ubuntu LTS | **`plein-carbu.fr`** (le `plein_carbu.fr` demandé est invalide) ; prod à la racine, `staging.`, `admin.` ; **Debian 13** ; runbook et scripts de mise en place | **Équipe** pour le nom et Debian ; **Claude** pour le tiret (contrainte technique) et le découpage des sous-domaines | ☐ |
