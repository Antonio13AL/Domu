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

# Manifesto (necesario para los scripts de base de datos) y árbol
# de dependencias de producción instalado en `prod-deps`.
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node --from=prod-deps /app/node_modules ./node_modules

# Código ejecutado en producción. Copia explícita: ni `tests/`, ni
# `docs/`, ni `coverage/`, ni ningún `.env` entran en la imagen.
COPY --chown=node:node --from=builder /app/server.js ./server.js
COPY --chown=node:node --from=builder /app/src ./src
COPY --chown=node:node --from=builder /app/database ./database

# Código y dependencias en solo lectura: el contexto llega con los
# permisos del repositorio (en este montaje, laxos), así que se
# retira todo bit de escritura antes de bajar de privilegios. Los
# enlaces de `node_modules/.bin` conservan su bit de ejecución, que
# necesitan los scripts de base de datos.
#
# El punto de entrada se marca ejecutable ANTES de ese `chmod`
# general (que retira escritura, no ejecución), para que el
# `ENTRYPOINT` funcione aunque el fichero llegue con permisos 644.
COPY --chown=node:node docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh && chmod -R a-w /app

EXPOSE 3000

# Usuario no root: la imagen oficial de Node trae el usuario `node`
# (uid 1000). La aplicación no escribe nada en disco (los logs van
# a stdout), así que solo necesita lectura.
USER node

# Las migraciones se ejecutan en cada arranque y, si todo va bien,
# se sustituye el shell por el proceso del `CMD` (PID 1).
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "server.js"]

# ---------------------------------------------------------------
# Salud del contenedor: liveness en `/api/v1/health` (el controlador
# responde 200 sin tocar la base de datos).
#
#   · Se usa el `node` de la propia imagen: sin `curl` ni `wget`
#     añadidos y con `fetch` global desde Node 18.
#   · El puerto sale de `PORT` (3000 por defecto), así que el
#     healthcheck sigue funcionando si se cambia en Compose.
#   · `--start-period` deja margen a las migraciones del
#     `ENTRYPOINT` antes de empezar a contar fallos; tres intentos
#     fallidos marcan el contenedor como `unhealthy`.
#   · El readiness con ping a MySQL (`/api/v1/health/ready`) no es
#     este: lo usará Compose para `condition: service_healthy`.
# ---------------------------------------------------------------
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
