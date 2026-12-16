# Service agents (Mastra) : serveur Node interne, joignable seulement par le service « web » (réseau Docker).
# « mastra build » sans --studio : Mastra Studio n'est jamais dans l'image de production.
FROM node:24-slim AS construction
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Tests et typage bloquent l'image, comme pour le site
RUN npm test && npm run typecheck && npx mastra build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production TZ=Europe/Paris HOST=0.0.0.0 PORT=4111 MASTRA_TELEMETRY_DISABLED=1
COPY --from=construction --chown=node:node /app/.mastra/output ./
USER node
EXPOSE 4111
CMD ["node", "index.mjs"]
