# ADR-006 — Framework de l'interface : React avec Next.js

**Statut :** proposée · **Date :** 15/12/2026

## Contexte

L'interface sert **un gestionnaire de flotte**, sur ordinateur ou sur téléphone. Elle doit montrer :
- les stations les moins chères (sans station fermée) ;
- le conseil « maintenant ou attendre » ;
- l'historique et les prévisions ;
- la date des données ;
- puis, en lot M6, un échange avec l'agent.

Elle doit respecter la charte existante :
- thème clair, encre #141414, fond #FAF7F2 ;
- orange #B8410A comme seul accent ;
- Fira Sans ;
- pas de rouge ni de vert ;
- cibles tactiles d'au moins 48 px.

L'interface actuelle (Flask, HTML et environ 330 lignes de JavaScript) fonctionne, mais elle sera remplacée (ADR-005).

## Options étudiées

| Option | Pour | Contre |
|---|---|---|
| **React avec Next.js** | Proposé par l'équipe ; même projet que l'API et l'agent (ADR-005) ; rendu côté serveur pour un premier affichage rapide sur mobile ; Mastra documente son intégration à Next.js ; plus grand choix de bibliothèques | Framework riche, avec une part de complexité (composants serveur et composants client) |
| Vue avec Nuxt | Plus simple à apprendre | Pas proposé par l'équipe ; intégration à Mastra moins documentée |
| Svelte avec SvelteKit | Léger, rapide | Plus petit écosystème ; même remarque pour Mastra |
| Rendu côté serveur en Python (Jinja, htmx) | Très simple, peu de JavaScript | Il faudrait garder un serveur Python pour l'interface, en plus de Next.js pour l'agent |
| React seul (Vite) | Simple, fichiers statiques | Il faudrait un serveur à part pour l'API et l'agent (Express) : refusé dans ADR-005 |

## Décision

**React avec Next.js** (App Router), dans le même projet que l'API (`web/`).
- **Pages rendues côté serveur par défaut :** la liste des stations et la date des données arrivent déjà calculées, sans attendre de JavaScript.
- **Composants côté client seulement là où il le faut :** choix du carburant et de la position, graphiques, échange avec l'agent.

## Conséquences

- **Charte :** les valeurs de [style.css](../../../etl/app_flotte/static/style.css) deviennent des variables CSS dans `web/app/globals.css`. Pas de bibliothèque de composants à thème imposé, ni de framework CSS qui ajouterait d'autres couleurs.
- **Graphiques :**
  - une bibliothèque légère, choisie au lot M4 ;
  - règles : une seule série par couleur, pas de double axe, une légende et un tableau des valeurs accessibles ;
  - l'état est toujours indiqué par un mot et un pictogramme (INV-8).
- **Accessibilité :** taille de texte minimale de 16 px sur mobile ; contraste vérifié ; l'interface reste utilisable sans l'agent.
- **Retrait de Flask :** Flask est retiré quand la page Next.js fait au moins tout ce que fait la page actuelle, vérifié écran par écran.
- **Risque :** les versions de Next.js changent vite (16.5.1 au 15/12/2026). Il faut épingler les versions et mettre à jour une fois par mois, avec les tests.

**Sources :** [Mastra — intégration Next.js](https://mastra.ai/en/docs/frameworks/web-frameworks/next-js) (consulté le 15/12/2026) ; versions relevées sur npm le 15/12/2026.
