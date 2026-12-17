# Runbook : mise en place de Plein Carbu (domaine, VPS, DNS, GitHub, base)

Version 1.0 · 15/12/2026 · Domaine : **plein-carbu.fr**

> **État au 17/12/2026** ([ADR-013](../architecture/decisions/ADR-013-deploiement-provisoire.md)) : `plein-carbu.fr` n'est pas encore acheté. Le site et Coolify
> sont en HTTPS sur des noms DuckDNS ; une seule application suit `dev` ; les ports d'administration sont fermés par
> `deploiement/serveur/pare_feu_docker.sh`. Les étapes 1 à 3 (domaine, DNS) et la création de staging restent à faire.

Règles valables pour toutes les étapes :

- Aucun mot de passe, aucune clé, aucune adresse de serveur dans le dépôt. Les valeurs vont dans le gestionnaire de mots de passe de l'équipe et dans les fichiers `*.env` ignorés par Git.
- Chaque étape se termine par une **vérification**. On ne passe pas à la suivante tant qu'elle n'est pas conforme.
- `<…>` désigne une valeur propre à l'équipe.

> **Nom de domaine.** `plein_carbu.fr` est impossible : le tiret bas (`_`) est interdit dans un nom de domaine, et aucun certificat HTTPS ne peut être émis pour un tel nom. On retient `plein-carbu.fr`, disponible à l'AFNIC le 15/12/2026.

| Adresse | Rôle | Branche |
|---|---|---|
| https://plein-carbu.fr | Production | `prod` |
| https://staging.plein-carbu.fr | Préproduction | `test` |
| — (non déployée) | Intégration | `dev` (branche par défaut) |
| https://admin.plein-carbu.fr | Administration Coolify | — |

---

## 1. Nom de domaine (OVHcloud)

1. Compte OVHcloud : activer la **double authentification**.
   - Chemin : Mon compte → Sécurité → Double authentification.
   - Méthode : application TOTP (une clé de sécurité en complément si possible).
   - Imprimer les codes de secours et les ranger hors ligne.
2. Commander `plein-carbu.fr` : 1 an, sans option e-mail ni hébergement.
   - Titulaire : l'entité du projet.
   - Diffusion des données personnelles du whois : désactivée (c'est le réglage par défaut de l'AFNIC pour un particulier).
3. Domaine → Informations générales :
   - **Protection contre le transfert** : activée (verrouillage du domaine) ;
   - **DNSSEC** : activé ;
   - **Renouvellement automatique** : activé.

**Vérification**
```bash
whois -h whois.nic.fr plein-carbu.fr | grep -Ei 'status|registrar'   # status: ACTIVE ; registrar: OVH
```
L'interface OVH affiche « Protection contre le transfert : activée ». La 2FA est demandée à la reconnexion.

## 2. VPS (OVHcloud VPS-2, Debian 13)

### 2.1 Commande

1. Commander un VPS-2 : 4 vCPU, 8 Go, 75 Go NVMe, datacentre en France (Gravelines ou Strasbourg), image **Debian 13**.
2. Sur le Mac, créer une clé dédiée :
   ```bash
   ssh-keygen -t ed25519 -C "plein-carbu-admin" -f ~/.ssh/plein_carbu
   ```
   La phrase de passe va dans le gestionnaire de mots de passe.
3. Recopier l'IPv4 et l'IPv6 du VPS dans `deploiement/.serveur.env` (copie de `.serveur.env.example`, ignoré par Git).

### 2.2 Pare-feu réseau OVH (avant le premier démarrage si possible)

Chemin : Bare Metal Cloud → IP → l'IPv4 du VPS → « Edge Network Firewall ». Règles, dans l'ordre :

| # | Action | Protocole | Port destination |
|---|---|---|---|
| 0 | Autoriser | TCP | 22 |
| 1 | Autoriser | TCP | 80 |
| 2 | Autoriser | TCP | 443 |
| 3 | Autoriser | TCP | (états établis : option « established ») |
| 4 | Autoriser | ICMP | — |
| 19 | Refuser | IPv4 | tous |

Ce pare-feu ne filtre que l'IPv4 : l'IPv6 est protégée par UFW et la chaîne `DOCKER-USER` (§ 2.4).

### 2.3 Durcissement (première connexion)

À la commande, coller la clé publique `~/.ssh/plein_carbu.pub` : OVH crée l'utilisateur `debian` avec cette clé et sudo.
```bash
scp -i ~/.ssh/plein_carbu deploiement/serveur/durcir_debian.sh debian@<IPV4_VPS>:
ssh -i ~/.ssh/plein_carbu debian@<IPV4_VPS> "sudo bash durcir_debian.sh <utilisateur> '$(cat ~/.ssh/plein_carbu.pub)'"
```

Le script fait, dans l'ordre :

- mises à jour ;
- utilisateur `<utilisateur>` avec sudo et la clé SSH ;
- SSH par clé uniquement : mots de passe désactivés, root refusé depuis l'extérieur et autorisé par clé seulement depuis la machine elle-même (Coolify en a besoin) ;
- UFW : seuls 22, 80 et 443 entrants ;
- fail2ban sur SSH ;
- mises à jour de sécurité automatiques, redémarrage à 4 h 30 si nécessaire.

**Garder une session ouverte** tant que ces trois tests n'ont pas réussi, dans un autre terminal :
```bash
ssh -i ~/.ssh/plein_carbu <utilisateur>@<IPV4_VPS> 'sudo whoami'          # → root
ssh -o PubkeyAuthentication=no <utilisateur>@<IPV4_VPS>                    # → Permission denied (publickey)
ssh -i ~/.ssh/plein_carbu root@<IPV4_VPS>                                  # → Permission denied
```

**Vérification sur le serveur**
```bash
sudo sshd -T | grep -E 'passwordauthentication|permitrootlogin|kbdinteractive'   # no / no / no
sudo ufw status verbose                                                          # 22, 80, 443 ALLOW
systemctl is-active fail2ban unattended-upgrades                                 # active / active
sudo unattended-upgrade --dry-run -d 2>&1 | tail -3                              # pas d'erreur
```

Raccourci côté Mac, dans `~/.ssh/config` :
```
Host plein-carbu
  HostName <IPV4_VPS>
  User <utilisateur>
  IdentityFile ~/.ssh/plein_carbu
```

### 2.4 Coolify

1. Installer :
   ```bash
   ssh plein-carbu 'curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash'
   ```
2. Créer le compte administrateur, **immédiatement**. Tant qu'il n'existe pas, le premier visiteur de `http://<IPV4_VPS>:8000` peut le créer. Pour ne pas exposer le port 8000, passer par un tunnel :
   ```bash
   ssh -N -L 8000:localhost:8000 plein-carbu      # puis ouvrir http://localhost:8000
   ```
   - Adresse e-mail de l'équipe et mot de passe de 24 caractères ou plus, depuis le gestionnaire.
   - Profil → **Two-factor authentication** : activer (TOTP) et sauvegarder les codes de récupération.
3. Settings → **Instance's Domain** : `https://admin.plein-carbu.fr`. Le DNS (étape 3) doit déjà pointer, sinon le certificat échoue.
4. Settings → désactiver « Registration allowed » : aucune inscription libre.
5. Fermer les ports d'installation (8000, 6001, 6002), que Docker publie en contournant UFW :
   ```bash
   scp deploiement/serveur/pare_feu_docker.sh plein-carbu:
   ssh plein-carbu 'ip -br a | grep -v lo'                    # nom de l'interface publique, ex. eth0
   ssh plein-carbu 'sudo bash pare_feu_docker.sh eth0'
   ```

**Vérification depuis le Mac**
```bash
bash deploiement/serveur/verifier_exposition.sh    # seuls 22, 80, 443 ouverts → « conforme »
curl -sI https://admin.plein-carbu.fr | head -1    # HTTP/2 200 ou 302, certificat valide
```

## 3. Lien entre le domaine et le VPS : zone DNS

Le détail de chaque enregistrement est dans `deploiement/dns/zone_plein-carbu.fr.md`. Il faut le remplir **avant** de donner les domaines à Coolify.

| Enregistrement | Ce qu'il fait |
|---|---|
| **A** `@`, `www`, `staging`, `admin` → IPv4 du VPS | Traduit le nom en adresse IPv4. Les quatre noms mènent au même serveur. Traefik (le proxy de Coolify) lit le nom demandé et l'envoie à la bonne application. |
| **AAAA** mêmes noms → IPv6 du VPS | Même chose en IPv6. À créer seulement si le VPS a une IPv6 active ; une AAAA fausse casse l'accès des clients IPv6. |
| **CAA** `0 issue "letsencrypt.org"` | Seule Let's Encrypt peut délivrer un certificat pour le domaine. |
| **TXT** `v=spf1 -all`, **TXT** `_dmarc` `p=reject`, DKIM vide | Le domaine n'envoie aucun e-mail : les messageries rejettent tout e-mail qui prétend venir de lui (anti-hameçonnage). |
| **NS** (fournis par OVH, ne pas toucher) | Indiquent quels serveurs font autorité pour la zone. |
| Pas de **MX** | Le domaine ne reçoit pas d'e-mail (pas de messagerie dans le MVP). |

TTL de 300 s pendant la mise en place, puis 3600 s.

**Vérification de la propagation** : lancer les commandes `dig` du fichier de zone, sur trois résolveurs (1.1.1.1, 8.8.8.8, 9.9.9.9). La propagation prend de quelques minutes à quelques heures.

**HTTPS.** Dans Coolify, chaque application reçoit son domaine en `https://…`. Traefik obtient et renouvelle seul les certificats Let's Encrypt (défi HTTP sur le port 80, d'où son ouverture). Le HTTP est redirigé vers le HTTPS.
```bash
for n in plein-carbu.fr staging.plein-carbu.fr admin.plein-carbu.fr; do
  echo | openssl s_client -connect $n:443 -servername $n 2>/dev/null | openssl x509 -noout -issuer -enddate
done                                   # émetteur Let's Encrypt, échéance à ~90 jours
curl -sI http://plein-carbu.fr | grep -i location    # → https://plein-carbu.fr/
```

## 4. Espaces GitHub

> **Décision à prendre.** Avec le plan GitHub **Free**, un dépôt **privé** n'a ni protection de branche ni détection de secrets. Trois options :
> - **dépôt public** : gratuit, tout est disponible (à condition qu'aucun secret ni aucune donnée personnelle n'y figure, ce qui est déjà la règle) ;
> - **GitHub Team** : 4 $ par utilisateur et par mois ;
> - **GitHub Education** : gratuit pour les étudiants.
>
> Dans les trois cas, gitleaks (`.github/workflows/secrets.yml`) bloque les secrets en plus.

1. **Organisation.** github.com → + → New organization → plan Free (ou Team) → nom `plein-carbu`. La création n'est possible que par l'interface web.
   - Settings → Authentication security → **Require two-factor authentication** pour tous les membres.
2. **Dépôt.** L'ADR-010 retient **un seul dépôt** `plein-carbu` (monorepo). Ses dossiers jouent le rôle des dépôts suggérés :

   | Dossier | Contenu |
   |---|---|
   | `etl/` | Données et collecte |
   | `web/mastra/` | Agents |
   | `web/` et `deploiement/` | Plateforme |
   | `docs/` | Documentation |

   Raison : une base de données commune, une seule PR pour une évolution de schéma, une équipe réduite.
3. **Équipes, droits et protection** : remplir `deploiement/github/equipe.env` (identifiants GitHub), puis lancer :
   ```bash
   gh auth status
   bash deploiement/github/configurer_github.sh
   ```

   | Qui | Droit | Ce que cela permet |
   |---|---|---|
   | Équipe `developpeurs` | Write | Pousser des branches, ouvrir et relire des PR |
   | Équipe `professeurs` | Read | Lire le code et commenter les PR, sans pouvoir modifier |
   | Propriétaires de l'organisation (2 au plus) | Admin | Gérer les réglages |

   Deux rulesets. `protection-dev` sur `dev` : PR obligatoire et `gitleaks` au vert, sans approbation (l'équipe avance vite).
   `protection-test-prod`, appliqué à `test` et `prod`, impose :
   - pas de push direct, pas de suppression, pas de force-push ;
   - une PR avec **1 approbation d'un autre membre** (son dernier push doit être relu par quelqu'un d'autre) ;
   - toutes les discussions résolues ;
   - le contrôle `gitleaks` au vert ;
   - aucune exception, y compris pour les administrateurs.

4. **Premier envoi** :
   ```bash
   git init -b dev && git add . && git status    # vérifier : aucun .env, aucun .csv, aucun dump
   gitleaks git . --no-banner || gitleaks dir . --no-banner
   git commit -m "Import initial" && git remote add origin git@github.com:plein-carbu/plein-carbu.git && git push -u origin dev
   git push origin dev:test dev:prod    # les trois branches partent du même commit
   ```
   Le ruleset est créé juste après ce premier envoi : relancer `configurer_github.sh` si la branche n'existait pas encore.
5. **Détection de secrets en local** : `brew install gitleaks pre-commit && pre-commit install`. Le fichier `.pre-commit-config.yaml` lance gitleaks à chaque commit.
6. **Lien avec Coolify.**
   - Coolify → Sources → **+ GitHub App** → installer l'app sur l'organisation `plein-carbu`, avec accès au seul dépôt `plein-carbu`.
   - Créer deux applications depuis ce dépôt :

   | Application | Branche | Domaine | Déploiement automatique |
   |---|---|---|---|
   | `plein-carbu-staging` | `test` | `https://staging.plein-carbu.fr` | Oui |
   | `plein-carbu-prod` | `prod` | `https://plein-carbu.fr`, `https://www.plein-carbu.fr` (redirection) | Oui |

   - Type de ressource : **Docker Compose**, fichier `docker-compose.yml` à la racine. Il construit trois services :
     `web` (Next.js, port 3000, le seul qui reçoit le domaine), `python` (graphiques, interne) et `pipeline`
     (flux toutes les 10 min, fichier annuel à 7 h, prévisions le lundi). La base n'y est pas : c'est la ressource de l'étape 5.1.
   - Cocher **Connect to Predefined Network**, pour que les services joignent la base par son nom interne.
   - Variables saisies dans Coolify, cochées « secret », jamais dans le dépôt :
     `DATABASE_URL_LECTURE` (rôle `datacarbu_lecture`) et `DATABASE_URL_CHARGEUR` (rôle `datacarbu_chargeur`).
     Plus tard : `GROQ_API_KEY`, `BETTER_AUTH_SECRET`.
   - Sur le serveur, la planification locale (launchd) n'existe plus : c'est le service `pipeline` qui s'en charge.

**Vérification**
```bash
gh api repos/plein-carbu/plein-carbu/rulesets --jq '.[].name'          # protection-dev, protection-test-prod
git push origin HEAD:test                                               # → refusé (« push declined due to repository rule »)
gh api orgs/plein-carbu/teams/professeurs/repos --jq '.[].permissions'  # pull: true, push: false
```
Fusionner une PR `dev` → `test` : Coolify → Deployments affiche un déploiement de `plein-carbu-staging` dans la minute.

## 5. Migration de la base

### 5.1 PostgreSQL dans Coolify

1. Projet `plein-carbu` → environnement `production` → + New → Database → **PostgreSQL 18**.
2. Réglages :
   - nom `plein-carbu-db` ;
   - mot de passe `postgres` généré par Coolify (à copier dans le gestionnaire) ;
   - **Make it publicly available : NON** ;
   - Persistent storage : volume `/var/lib/postgresql/data` (créé par défaut, à vérifier) ;
   - limite mémoire : 2 Go.
3. Démarrer. Récupérer l'adresse interne du conteneur :
   ```bash
   ssh plein-carbu "sudo docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' \$(sudo docker ps -qf name=postgres)"
   ```

### 5.2 Tunnel SSH (le port 5432 n'est jamais ouvert sur Internet)

```bash
ssh -N -L 15432:<ip_conteneur>:5432 plein-carbu     # laisser ouvert dans un terminal
```
La base répond alors sur `localhost:15432`, côté Mac uniquement.

### 5.3 Migration

**Méthode directe : `export.sql` importé dans Coolify (testée le 16/12/2026 sur un PostgreSQL 18 vide, sans rôles).**
Plus rien à faire à la main sur la base : le service `initialisation` de `docker-compose.yml` la remet en ordre à chaque déploiement.

1. Importer `export.sql` dans la base Coolify, en `postgres` : Coolify → `plein-carbu-db` → **Import Backup**, ou par le tunnel (§ 5.2) :
   ```bash
   psql "postgresql://postgres@localhost:15432/postgres" -f export.sql    # mot de passe demandé
   ```
   - Environ 80 erreurs `role "…" does not exist` sont **normales** : les rôles n'existent pas encore.
   - Les données sont dans la base `postgres` (ou celle choisie) : c'est son nom qui ira dans les variables.
2. Générer les variables (§ 6.1), coller, déployer. Au déploiement, `initialisation` (migrations 001, 005, 002, 003, 004) :
   - crée les 4 rôles avec les mots de passe des variables ;
   - donne les tables `public` au chargeur, `auth` à `datacarbu_auth`, `mastra` à `datacarbu_mastra` (005) ;
   - pose les droits : lecture seule pour le site, chaque rôle limité à son schéma ;
   - s'arrête ; si elle échoue, aucun autre service ne démarre et l'ancienne version reste en ligne.
3. **Vérification** : journal du service `initialisation` dans Coolify → `base prête`, `tables : auth 4, mastra 47, public 12`.
4. `export.sql` contient le compte de test (`@exemple.test`) et 3 sessions : il fonctionne donc en ligne avec son mot de passe local.
   Pour la démonstration, c'est pratique ; avant d'ouvrir aux pilotes, préférer la méthode par fichier préparé ci-dessous
   (sans aucun compte) et créer les vrais comptes (§ 6.3). Ne jamais copier `export.sql` ailleurs que sur le Mac et le serveur.

**Méthode par fichier préparé (testée le 16/12/2026 sur un PostgreSQL 18 vide)** : données `public` seules, sans comptes ni traces.

1. Fabriquer le fichier sur le Mac :
   ```bash
   bash deploiement/base/preparer_import.sh
   ```
   - Le script crée `deploiement/.base.env`, avec 4 mots de passe aléatoires, s'il n'existe pas.
   - Il écrit `deploiement/base/import_coolify.local.sql.gz` (environ 57 Mo, ignoré par Git, droits 600). Le fichier contient : rôles et schémas, données du schéma `public` seulement, droits, tables vides `auth` et `mastra`, contrôle des comptes.
   - Contrairement à `export.sql`, il ne contient ni le compte de test, ni des jetons de session, ni les traces d'essai des agents.
2. Ouvrir le tunnel (§ 5.2). Dans `deploiement/.base.env`, remplacer `MOT_DE_PASSE_COOLIFY` par le mot de passe `postgres` de Coolify.
3. Charger :
   ```bash
   bash deploiement/base/importer_coolify.sh
   ```
   - Le script crée la base `datacarbu` et importe le fichier en quelques minutes.
   - Il refuse de charger si la base contient déjà des tables.
   - **Vérification** : toutes les lignes affichent `conforme`, puis `schéma auth 4`, `schéma mastra 6`, `schéma public 12`.
4. Générer les variables de l'application (§ 6.1). Elles reprennent les mêmes mots de passe.

**Ancienne méthode, équivalente** (`migrer_base.sh`, restauration directe par le tunnel) :

1. **Changer le mot de passe de la base locale** avant tout : il a circulé en clair pendant le projet.
2. Copier `deploiement/.base.env.example` en `deploiement/.base.env` et générer les quatre mots de passe des rôles :
   ```bash
   openssl rand -base64 32 | tr -d '/+=' | cut -c1-32
   ```
3. Lancer :
   ```bash
   bash deploiement/base/migrer_base.sh
   ```
   Le script :
   - crée la base `datacarbu` ;
   - crée les rôles et schémas (`etl/migrations/001_roles_schemas.sql`) ;
   - sauvegarde la base locale (`pg_dump -Fc`, environ 56 Mo) et la restaure via le tunnel, en une seule transaction ;
   - pose les droits de lecture (`002_droits_lecture.sql`) ;
   - compare les comptes avec la base d'origine (`deploiement/base/verifier_base.sql`).

   Les chaînes de connexion sont masquées dans l'affichage.

**Vérification** : toutes les lignes affichent `conforme`.
```bash
bash deploiement/serveur/verifier_exposition.sh   # 5432 et 5433 toujours fermés
```

### 5.4 Sauvegarde quotidienne vers un stockage S3 externe

1. OVHcloud Public Cloud → Object Storage → créer un conteneur S3 `plein-carbu-sauvegardes`.
   - Région **différente** du VPS (VPS à Gravelines, stockage à Strasbourg, par exemple).
   - Créer un utilisateur S3 dédié, avec droits limités à ce conteneur.
2. Coolify → Settings → **S3 Storages** → + Add :
   - endpoint `https://s3.<région>.io.cloud.ovh.net` ;
   - bucket, région, clés (copiées depuis OVH, jamais dans le dépôt) ;
   - bouton **Validate connection**.
3. `plein-carbu-db` → Backups → + Add :
   - fréquence `0 3 * * *` (3 h, avant le chargement de 7 h) ;
   - **Save to S3** coché ;
   - rétention : 7 sauvegardes locales, 30 sur S3.
4. Lancer une première sauvegarde avec **Backup Now**. Elle doit apparaître dans le conteneur S3.

### 5.5 Test de restauration (obligatoire, puis chaque mois)

Une sauvegarde qui n'a jamais été restaurée ne prouve rien.

1. Télécharger la dernière sauvegarde depuis l'interface OVH du conteneur S3, ou en ligne de commande :
   ```bash
   aws s3 cp --endpoint-url https://s3.<région>.io.cloud.ovh.net s3://plein-carbu-sauvegardes/<chemin>/<fichier>.dmp /tmp/test.dmp
   ```
2. La restaurer dans une base **jetable** du Mac, sans toucher la prod :
   ```bash
   PG=/opt/homebrew/opt/postgresql@18/bin
   $PG/createdb -p 5433 test_restauration
   $PG/pg_restore -p 5433 --no-owner --no-acl -d test_restauration /tmp/test.dmp
   $PG/psql -p 5433 -d test_restauration -f deploiement/base/verifier_base.sql
   $PG/dropdb -p 5433 test_restauration && rm /tmp/test.dmp
   ```
3. Noter dans `deploiement/JOURNAL_RESTAURATIONS.md` : date, fichier, durée, résultat.

En continu : la base `public` de staging est restaurée chaque nuit depuis la dernière sauvegarde de prod (voir ENVIRONNEMENTS_SECURITE_BUDGET § 3). Un échec de cette tâche signale une sauvegarde inutilisable.

**Vérification** : `verifier_base.sql` affiche `conforme` sur la base restaurée.

---

## 6. Application, comptes clients et agents (Coolify)

Une application Coolify par environnement : **staging**, construite depuis la branche `test`, et **production**, construite depuis la branche `prod`. Type : **Docker Compose**, fichier `docker-compose.yml`.
Tant que staging n'existe pas, l'application unique peut suivre `dev` ; la repasser sur `test` dès que staging est créé.

Ordre de démarrage à chaque déploiement : `initialisation` (base, puis s'arrête) → `python`, `pipeline`, `agents` → `web`.

### 6.1 Variables (toutes cochées « secret », valeurs différentes par environnement)

Symptôme si elles manquent : le déploiement s'arrête avant la construction, avec `required variable DATABASE_URL_LECTURE is missing a value`. C'est voulu (`${VAR:?}` dans `docker-compose.yml`) : sans base, l'application ne démarre jamais à moitié.

Méthode rapide :
1. Base créée (§ 5) : vide, importée depuis `export.sql`, ou migrée.
2. Lancer, puis coller l'adresse demandée (saisie masquée) : Coolify → `plein-carbu-db` → « Postgres URL (internal) », en entier.
   ```bash
   bash deploiement/coolify/generer_variables.sh staging
   ```
   - Le script écrit `deploiement/coolify/variables.staging.local.env` (ignoré par Git) et n'affiche aucune valeur.
   - Les 4 adresses des rôles reprennent l'hôte et la **base** de cette adresse ; relancé, il garde les secrets déjà générés.
3. Y remplacer `GROQ_API_KEY=A_SAISIR` par une clé neuve.
4. Coolify → application → Environment Variables → **Developer view** : coller le contenu, Save, cocher « secret », puis **Redeploy**.
5. Vérifier la branche suivie par l'application : `test` pour staging, `prod` pour la production.

Modèle commenté : `deploiement/coolify/variables.env.example`.


| Variable | Valeur |
|---|---|
| `DATABASE_URL_ADMIN` | « Postgres URL (internal) » de `plein-carbu-db`, telle quelle ; utilisée seulement par `initialisation` |
| `DATABASE_URL_LECTURE`, `DATABASE_URL_CHARGEUR`, `DATABASE_URL_AUTH`, `DATABASE_URL_MASTRA` | Une chaîne par rôle, même hôte et même base que l'admin ; le mot de passe est posé sur le rôle à chaque déploiement |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://staging.plein-carbu.fr` ou `https://plein-carbu.fr` |
| `PLATEFORME_CLE`, `AGENTS_CLE` | `openssl rand -hex 32` chacune, distinctes |
| `GROQ_API_KEY` | Clé Groq **neuve** (console.groq.com → API Keys). Ne jamais réutiliser une clé qui a circulé dans un message |

### 6.2 Domaine et exposition

- Domaine sur le service **web** seulement : port 3000.
- Les services **agents**, **python** et **pipeline** n'ont **ni domaine ni port publié**. Ils se joignent par leur nom (`http://agents:4111`) sur le réseau Docker.
- Mastra Studio n'est pas dans l'image (`mastra build` sans `--studio`). On ne l'utilise qu'en local, avec `cd agents && npm run dev`.
- Cocher « Connect to Predefined Network » pour joindre la base.

### 6.3 Premier déploiement

1. Rien à lancer à la main : le service `initialisation` applique les migrations à chaque déploiement (toutes idempotentes).
   Une **nouvelle** migration s'ajoute à `ORDRE` dans `etl/automatisation/initialiser_base.py`, après un `pg_dump` (INV-7) via une sauvegarde Coolify.
2. Créer chaque compte client depuis le Mac, par le tunnel (§ 5.2), avec `DATABASE_URL_AUTH` pointant sur `localhost:15432` :
   ```bash
   cd web && npx tsx --env-file=.env.production.local scripts/creer_compte.ts client@entreprise.fr "Nom Prénom"
   ```
   - Le mot de passe s'affiche **une seule fois**. Le transmettre par un canal séparé de l'e-mail.
   - Il n'y a pas d'inscription libre : la route d'inscription répond « désactivée ».

### 6.4 Déploiement automatique depuis GitHub

1. Coolify → application → **Configuration** → source GitHub (GitHub App Coolify installée sur le dépôt) → branche suivie.
2. **Advanced** → cocher **Auto Deploy** : chaque push sur la branche suivie (donc chaque PR fusionnée) déploie seul.
3. Garde-fous, sans rien à faire :
   - la CI (`.github/workflows/tests.yml` et `secrets.yml`) bloque la PR si un test ou gitleaks échoue (contrôles `web`, `agents`, `python`, `gitleaks` obligatoires dans les règles du dépôt) ;
   - chaque Dockerfile relance les tests : une construction rouge ne remplace pas la version en ligne ;
   - `initialisation` en échec : aucun service applicatif ne redémarre sur une base incohérente.
4. Promotion : PR `dev` → `test` (staging se déploie), puis PR `test` → `prod` (production se déploie). Jamais de push direct.

### 6.5 Vérifications

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://plein-carbu.fr/autour              # 200 : écran public (ADR-012)
curl -s -o /dev/null -w "%{http_code}\n" https://plein-carbu.fr/agents              # 307 vers /connexion (équipe)
curl -s -o /dev/null -w "%{http_code}\n" https://plein-carbu.fr/api/v1/agents       # 401 sans session
curl -s -o /dev/null -w "%{http_code}\n" --max-time 5 http://plein-carbu.fr:4111/   # échec : port fermé
```

Dans Coolify, les 4 services doivent être **healthy**. Ensuite, côté navigateur :

1. Se connecter.
2. Assistant : « Préviens-moi si le gazole passe sous 1,60 € dans le Rhône ».
3. L'action apparaît dans « Actions à valider ». La refuser.

Coût et traces : table `mastra.journal_generation` (jetons, coût en dollars) et `mastra.journal_outil`.

## Récapitulatif des contrôles

| # | Contrôle | Commande ou lieu | Attendu |
|---|---|---|---|
| 1 | Domaine verrouillé, DNSSEC actif | OVH, `dig +dnssec` | Activé, RRSIG présent |
| 2 | SSH par clé uniquement, root refusé | `ssh -o PubkeyAuthentication=no …` | Refusé |
| 2 | Ports exposés | `verifier_exposition.sh` | 22, 80, 443 seulement |
| 2 | Coolify en HTTPS avec 2FA | https://admin.plein-carbu.fr | Certificat valide, code 2FA demandé |
| 3 | DNS propagé | `dig` sur 3 résolveurs | Adresse du VPS partout |
| 3 | HTTPS sur les 3 noms | `openssl s_client` | Let's Encrypt |
| 4 | Push direct sur `test` | `git push origin HEAD:test` | Refusé |
| 4 | Secret dans une PR | Ajouter une fausse clé `gsk_…` | Contrôle gitleaks rouge, fusion bloquée |
| 4 | Fusion sur `test` | Coolify → Deployments | Déploiement de staging lancé |
| 5 | Base non publique | `verifier_exposition.sh` | 5432 fermé |
| 5 | Données migrées | `verifier_base.sql` | Tout `conforme` |
| 5 | Restauration | § 5.5 | Tout `conforme` |
| 6 | Pages et API sans session | § 6.5 | 307 / 401 |
| 6 | Service agents non exposé | § 6.5 | Port 4111 fermé, pas de domaine |
| 6 | Action d'agent | Assistant puis « Actions à valider » | Rien d'écrit avant « Valider » |
