# ADR-008 — Fournisseur du modèle de langage : Groq, offre gratuite

**Statut :** acceptée, **choix de l'équipe** · **Date :** 15/12/2026 · **Remplace :** la version précédente de cette fiche (API Claude), voir le journal de revue, A-38.

## Contexte

L'agent Mastra (ADR-007) a besoin d'un modèle de langage qui :
- comprend une question en français ;
- choisit le bon outil, avec les bons paramètres ;
- rédige une réponse courte en recopiant exactement les chiffres fournis.

**Volume attendu pour le pilote :** environ 10 questions par jour. Chaque question demande 2 à 4 appels au modèle (choix des outils, puis rédaction), soit environ 6 000 jetons en entrée et 1 500 en sortie au total.

**Données envoyées :** la question, puis les résultats des outils, c'est-à-dire des prix, des stations et des prévisions. Ce sont des **données publiques**, sans donnée personnelle.

**L'équipe veut un assistant gratuit.** Mastra se connecte aux fournisseurs avec un nom de modèle au format `fournisseur/modèle` et une clé lue dans l'environnement : changer de fournisseur revient à changer **un réglage**, pas le code.

## Options étudiées

| Option | Coût pour le pilote | Qualité pour l'usage d'outils | Données | Limites |
|---|---|---|---|---|
| **Groq, offre gratuite** (modèles ouverts : gpt-oss-120b, gpt-oss-20b, Qwen) | **0 €**, sans carte bancaire | Bonne pour gpt-oss-120b, à vérifier sur nos questions | Société américaine ; Groq déclare ne pas entraîner ses modèles sur les données des clients ; « zéro conservation » activable | Quotas par minute et par jour, qui ont changé plusieurs fois en 2026 (voir ci-dessous) ; aucune garantie de service |
| API Claude (Anthropic) | ≈ 0,40 $ par mois (Haiku 5.5) à ≈ 15 $ par mois (Opus 5.5) | Très bonne | Traitées hors de France | Payant |
| API Mistral | ≈ 0,50 $ par mois (Small 4) | Bonne | Société française | Payant ; API réservée aux clients professionnels depuis août 2026, selon une source |
| API Grok (xAI) | ≈ 3,50 $ par mois (`grok-4.3`) | Bonne | Société américaine | **Pas gratuite** : les crédits gratuits ont pris fin, selon les sources les plus récentes |
| Ollama sur notre VPS | 0 € | Petits modèles moins fiables pour les outils | Restent sur le serveur | 2 à 15 jetons par seconde sans carte graphique ; un modèle de 7 à 8 milliards de paramètres occuperait les 8 Go du serveur (ADR-003) |

**Quotas de l'offre gratuite de Groq.** Les sources de tiers ne concordent pas :
- pour gpt-oss-120b, gpt-oss-20b et Qwen : 30 requêtes par minute, 1 000 par jour, 8 000 jetons par minute, 200 000 jetons par jour ;
- une source annonce une baisse à **10 requêtes par minute et 100 par jour** depuis le 14/12/2026, sans changement des plafonds de jetons. Cette baisse n'a pas pu être confirmée sur la page officielle ;
- les modèles Llama auraient quitté l'offre gratuite en août 2026.

## Décision

**Groq, offre gratuite**, appelé par Mastra avec la clé `GROQ_API_KEY` :
- **Modèle :** c'est un réglage, `LLM_MODELE`. Valeur proposée : **gpt-oss-120b**, le plus grand modèle ouvert de l'offre gratuite. L'identifiant exact au format Mastra (`groq/…`) est à relever dans la liste des modèles Groq de Mastra au moment de l'installation.
- **Plafonds dans l'application, réglés sous le quota le plus bas annoncé** (100 requêtes par jour) :
  - **25 questions par jour** au maximum, soit 100 requêtes au pire si chaque question en fait 4 ;
  - au plus 4 appels au modèle par question ;
  - au plus 8 000 jetons par question.
- **Quota dépassé (erreur 429), service indisponible, réponse trop lente (plus de 30 s) ou vérification des nombres échouée :** l'application affiche la **réponse sans IA** construite par le code (ADR-007). L'interface reste complète.
- **« Zéro conservation des données »** activé dans les réglages de données de la console Groq.
- **Ollama :** utile en développement hors ligne, pas en production (raisons ci-dessus).

## Conséquences

- **Coût : 0 €**, tant que le pilote reste dans l'offre gratuite. Aucune limite de dépense à régler.
- **Risque principal :** l'offre gratuite n'a **aucune garantie**. Groq a déjà réduit ses quotas et retiré des modèles en 2026, et peut recommencer.
  - Chaque erreur 429 est journalisée.
  - IF plus de 10 % des questions d'une semaine finissent en réponse sans IA à cause du quota, THEN l'équipe choisit entre le plan payant de Groq et un autre fournisseur. C'est une ligne de réglage, sans changement de code. Les options payantes les moins chères étudiées coûtent moins de 1 € par mois.
- **Qualité à prouver :** gpt-oss-120b est un modèle ouvert, moins éprouvé sur le français que les modèles commerciaux. Le **gate de 20 questions réelles** (ADR-007) décide de la mise en service : 100 % de nombres exacts et des réponses jugées utiles par le pilote. IF le gate échoue avec gpt-oss-120b, THEN on essaie un autre modèle de l'offre gratuite, puis, avec l'accord de l'équipe, un modèle payant.
- **Localisation des données :**
  - Groq est une société américaine. Le lieu de traitement n'est pas documenté clairement.
  - Seules des données publiques lui sont envoyées, jamais de nom ni d'adresse e-mail.
  - IF des données de la flotte (véhicules, trajets) entrent un jour dans la base, THEN cette décision est à revoir.
- **Secret :** `GROQ_API_KEY` est stockée dans les variables de Coolify, jamais dans GitHub ni dans le navigateur.
- **Ce qui ne change pas :** les agents IA de développement de l'équipe (Claude Code) continuent d'utiliser leur propre accès, hors production (architecture, AD-10).

**Sources (consultées le 15/12/2026) :**
- Mastra : [Groq dans Mastra](https://mastra.ai/models/providers/groq), [variables d'environnement](https://mastra.ai/models/environment-variables), [journal des changements, 11/02/2026](https://mastra.ai/blog/changelog-2026-02-11)
- Quotas gratuits de Groq : [fireplexity.org](https://fireplexity.org/groq-free-tier/), [opengpuradar.com](https://opengpuradar.com/providers/groq), [aiforgeguide.com](https://aiforgeguide.com/groq-api-free-tier/), [getoffgridai.co](https://getoffgridai.co/articles/groq-rate-limits-in-2026-free-tier-limits-and-how-to-get-past-429/), [benchlm.ai](https://benchlm.ai/free-tier/groq)
- Données chez Groq : [Groq — Your Data](https://console.groq.com/docs/your-data), [politique de confidentialité](https://groq.com/privacy), [forum Groq](https://community.groq.com/t/data-privacy/402)
- Grok (xAI), plus gratuit : [freakyjolly.com](https://freakyjolly.com/how-to-get-grok-api-key/), [aitoolsrecap.com](https://aitoolsrecap.com/Blog/how-to-get-free-grok-api-credits-2026)
- Mistral : [grille officielle](https://mistral.ai/pricing/api/), [agentdeals.dev](https://agentdeals.dev/mistral-api-pricing-2026)
- Ollama sans carte graphique : [itsfoss.com](https://itsfoss.com/testing-local-llms-without-gpu), [findstack.com](https://findstack.com/resources/how-to-install-ollama-on-a-vps)
- Tarifs Claude : documentation de l'API Claude
