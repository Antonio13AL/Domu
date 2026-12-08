# =============================================================
# Frontend Domu — imagen multi-stage (build con Node + Nginx).
# =============================================================
#
# Etapas:
#   1. `base`    — Node 24.
#   2. `builder` — `npm ci` completo + `npm run build` → `dist/`.
#                  Es la única etapa que ve el código fuente.
#   3. `runtime` — Nginx (variante `unprivileged`, no root) sirve
#                  SOLO `/app/dist`. Ni `node_modules`, ni `src/`,
#                  ni `test/`, ni `.env` llegan a la imagen final.
#
# Variables de build: cualquier `VITE_*` es PÚBLICA (Vite la
# incrusta en el bundle), por eso el contexto de build no contiene
# ningún `.env` (lo garantiza `.dockerignore`) y el valor se pasa
# con `--build-arg`.
#
# Uso:
#   docker build -t domu-frontend ./frontend
#   docker run --rm -p 8080:8080 domu-frontend
#   → http://localhost:8080
#
#   (desde la raíz del repositorio, todo el proyecto de una vez)
#   docker compose --env-file backend/.env up -d --build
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
# 2. builder — dependencias completas + build de producción.
#    El `node_modules` de esta etapa (con las devDependencies que
#    necesita Vite) NUNCA se copia a la imagen final.
# ---------------------------------------------------------------
FROM base AS builder
# Manifesto y lock: primero solo estos dos para que la capa de
# `npm ci` se cachee mientras no cambien (ahorra la instalación
# completa en cada cambio de código).
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# `VITE_API_BASE_URL` se expone en `import.meta.env` y viaja dentro
# del bundle. Por defecto `/api/v1`, que es la ruta que Nginx
# proxyará hacia el backend: el bundle siempre llama a una
# ruta relativa del mismo origen, así no hace falta configurar CORS.
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# ---------------------------------------------------------------
# 3. runtime — Nginx sirve los artefactos de producción.
#    Único `COPY` de la etapa publicada: `dist/`. No hay capa de
#    dependencias, ni fuentes, ni secretos que auditar más allá de
#    los propios archivos estáticos.
#
#    Base `nginxinc/nginx-unprivileged` (misma línea `stable` y
#    mismo entrypoint que `nginx:stable-alpine`), en la imagen
#    oficial obligaría a cirugía de configuración sin poder probarla:
#      · proceso como `nginx` (uid 101) — sin `user` directive;
#      · escucha en `8080` (los puertos <1024 necesitan root);
#      · `pid /tmp/nginx.pid` y `*_temp_path` en `/tmp` (un root
#        no puede escribir en `/var/run`);
#      · el entrypoint salta con log si no puede tocar la config
#        (verificado en su repo), así que seguirá siendo no-root.
# ---------------------------------------------------------------
FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY --chown=nginx:nginx --from=builder /app/dist /usr/share/nginx/html
# VirtualHost con fallback SPA: sustituye al `default.conf` de la imagen
# (misma ruta). La copia ocurre en el build, así que en runtime el fichero
# es de solo lectura y el usuario `nginx` no necesita permisos de escritura
# en /etc/nginx.
COPY --chown=nginx:nginx --chmod=0644 nginx/default.conf /etc/nginx/conf.d/default.conf
# Contenido inmutable + guardias de secretos, en una sola capa:
#   · retira el bit de escritura de lo servido (mismo criterio que
#     el `chmod -R a-w /app` del backend): los directorios
#     conservan `r-x` y los ficheros `r--`, así que Nginx (no
#     root) los sirve y nadie los modifica en el contenedor;
#   · si algún `.env` llegara a `dist/`, el BUILD falla aquí en
#     lugar de publicar la imagen;
#   · idem con patrones de secreto en cualquier fichero servido
#     (claves JWT, contraseñas de BD, claves privadas). Las
#     variables públicas `VITE_*` no están en la lista: viajan en
#     el bundle a propósito.
RUN set -eu; \
    if ls /usr/share/nginx/html/.env* >/dev/null 2>&1; then \
      echo 'ERROR: hay un .env entre los artefactos servidos' >&2; exit 1; \
    fi; \
    if grep -rIl -e JWT_SECRET -e DB_PASSWORD -e DB_ROOT_PASSWORD -e 'BEGIN .*PRIVATE KEY' /usr/share/nginx/html; then \
      echo 'ERROR: patrón de secreto en los artefactos servidos' >&2; exit 1; \
    fi
# Usuario no root explícito (auditable en la imagen; la base ya lo
# trae): `USER` va después del último `COPY`/`RUN`, que corren como
# root en la construcción.
USER nginx
# Sin ENTRYPOINT propio: la imagen ya trae `/docker-entrypoint.sh`,
# que recoge el `CMD` como argumentos y propaga SIGTERM/SIGINT al
# proceso `nginx` (PID 1 real).
CMD ["nginx", "-g", "daemon off;"]
