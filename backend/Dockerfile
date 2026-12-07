# =============================================================
# Backend Domu — imagen multi-stage.
# =============================================================
#
# Etapas:
#   1. `base`      — Node 24 (misma rama mayor que el desarrollo).
#   2. `builder`   — árbol de dependencias COMPLETO (incluye las de
#                    desarrollo) y fuentes. Es la etapa en la que
#                    vivirán las comprobaciones de build cuando el
#                    proyecto las necesite; su `node_modules` NUNCA
#                    llega a la imagen final.
#   3. `prod-deps` — solo `dependencies` (`npm ci --omit=dev`).
#   4. `runtime`   — la única etapa publicada: copia las
#                    dependencias de producción y el código, sin más.
#
# Uso:
#   docker build -t domu-backend ./backend
#   docker run --rm -p 3000:3000 --env-file backend/.env domu-backend
# =============================================================

# ---------------------------------------------------------------
# 1. base — versión de Node y ajustes de npm comunes a las etapas.
# ---------------------------------------------------------------
FROM node:24-alpine AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

# ---------------------------------------------------------------
# 2. builder — dependencias completas + fuentes.
# ---------------------------------------------------------------
FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# ---------------------------------------------------------------
# 3. prod-deps — solo dependencias de producción.
#    Este es el árbol que verá la imagen final.
# ---------------------------------------------------------------
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---------------------------------------------------------------
# 4. runtime — la única etapa publicada.
# ---------------------------------------------------------------
FROM node:24-alpine AS runtime
WORKDIR /app

# Producción. Se fija aquí y NO en `base`: si `NODE_ENV=production`
# estuviera en las etapas de build, el `npm ci` de `builder`
# omitiría las dependencias de desarrollo. Con este valor
# `loadEnv()` exige secretos reales (rechaza las plantillas de
# `.env.example`) y el logger pasa a `combined`.
ENV NODE_ENV=production

# Manifesto del paquete y árbol de dependencias de producción
# instalado en `prod-deps`.
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node --from=prod-deps /app/node_modules ./node_modules

# Código ejecutado en producción. Copia explícita y mínima: solo la
# aplicación. Ni `tests/`, ni `docs/`, ni `coverage/`, ni ningún
# `.env`, ni `database/` (migraciones y seed) entran en la imagen:
# el esquema lo aplica el equipo fuera del workflow, no el contenedor.
COPY --chown=node:node --from=builder /app/server.js ./server.js
COPY --chown=node:node --from=builder /app/src ./src

# Código y dependencias en solo lectura: el contexto llega con los
# permisos del repositorio (en este montaje, laxos), así que se
# retira todo bit de escritura antes de bajar de privilegios. Los
# enlaces de `node_modules/.bin` conservan su bit de ejecución.
RUN chmod -R a-w /app

EXPOSE 3000

# Usuario no root: la imagen oficial de Node trae el usuario `node`
# (uid 1000). La aplicación no escribe nada en disco (los logs van
# a stdout), así que solo necesita lectura.
USER node

# Sin `ENTRYPOINT`: el `CMD` en forma JSON se ejecuta directamente
# como PID 1, de modo que `node server.js` recibe SIGTERM/SIGINT del
# orquestador sin un shell intermedio que las engulla.
#
# Tampoco se ejecutan migraciones al arrancar: `database/` ya no está
# en la imagen y el esquema lo aplica el equipo fuera del workflow
# (flujo de despliegue: Actions → Docker Hub → watchtower).
CMD ["node", "server.js"]
