# Site Next.js en mode « standalone » (serveur Node minimal, sans node_modules complet).
FROM node:24-slim AS dependances
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-slim AS construction
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=dependances /app/node_modules ./node_modules
COPY . .
# Les tests et le typage bloquent l'image : un déploiement ne passe jamais avec un test rouge
RUN npm test && npm run typecheck && npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 TZ=Europe/Paris
COPY --from=construction --chown=node:node /app/.next/standalone ./
COPY --from=construction --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
