# Plein Carbu · application web

Next.js 16 (React 19, App Router) sur Node.js ; tests avec Vitest (moteur Vite).

| Partie | Source des données |
|---|---|
| Prix (moyennes nationales, stations les moins chères) | PostgreSQL, lu par Node (`/api/v1/prix`) |
| Carte de France | PostgreSQL : latitude et longitude des stations (`/api/v1/stations`), Leaflet + OpenStreetMap |
| Graphiques en temps réel | Service Python `etl/app_flotte` (flux officiel toutes les 10 min, historique, prévisions), relayé par `/api/v1/python/…` et actualisé dans la page toutes les minutes |

## Lancer
```bash
cp .env.example .env.local      # renseigner DATABASE_URL_LECTURE (jamais dans Git)
npm install
npm run build && npm start      # http://localhost:3000
# ou, depuis la racine du projet : bash lancer_app.sh (démarre aussi le service Python)
```

## Vérifier
```bash
npm test          # Vitest : règles de prix, validation des paramètres, passerelle Python
npm run typecheck
```

Le navigateur ne parle qu'à Next.js : la base et le service Python restent internes. Seules les routes Python `direct`, `historique`, `previsions`, `diagnostic` et `etat` passent par la passerelle.
