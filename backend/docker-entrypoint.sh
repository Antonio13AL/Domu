#!/bin/sh
# =============================================================
# ⚠️ NO USADO POR LA IMAGEN PUBLICADA (2026-12-07)
# =============================================================
#
# Este script era el `ENTRYPOINT` de la imagen backend y ejecutaba
# las migraciones en cada arranque. Se dejó de usar porque la imagen
# publicada contiene **únicamente la aplicación**: sin `database/`
# (migraciones ni seed) y sin `docker-entrypoint.sh`, de acuerdo con
# el flujo de despliegue (Actions → Docker Hub → watchtower) en el
# que el esquema lo aplica el equipo **fuera** del workflow.
#
# El Dockerfile usa ahora `CMD ["node", "server.js"]` sin
# `ENTRYPOINT`, así que el proceso es PID 1 directamente.
#
# Se conserva el fichero por reversibilidad: si se quisiera volver a
# migrar en el arranque, habría que volver a copiarlo en la etapa
# `runtime`, restaurar su `ENTRYPOINT` y ampliar la lista blanca de
# `scripts/verifyImageSecrets.js`.
# =============================================================

# =============================================================
# Punto de entrada de la imagen backend de Domu.
# =============================================================
#
# Secuencia de arranque del contenedor:
#
#   1. Migraciones — `node database/migrate.js`. Es un proceso
#      idempotente: asegura `schema_migrations`, comprueba los
#      checksums y aplica solo las pendientes. Si falla, el
#      contenedor no debe arrancar con un esquema a medias, así
#      que se propaga el error (código distinto de cero) y el
#      orquestador verá el fallo en los logs y en el estado.
#   2. Proceso de la aplicación — se lanza con `exec` para que
#      el PID 1 pase a ser el propio proceso indicado en el `CMD`
#      (por defecto `node server.js`) y reciba directamente
#      SIGTERM/SIGINT del orquestador (parada limpia, sin señales
#      engullidas por un shell intermedio).
#
# El `CMD` se recibe como argumentos: cualquier comando con el que
# se sustituya el `CMD` (p. ej. `docker run … domu-backend node
# database/seed.js`) también pasa por las migraciones.
#
# La orden de migración no se retiene: si MySQL aún no está
# disponible, se sale con error. En Compose la espera la resuelve
# `depends_on: condition: service_healthy` del servicio `db`
#
# `set -o pipefail` no existe en el `sh` de Alpine (busybox): se usa
# `set -eu`, que basta para este flujo sin tuberías.
# =============================================================

set -eu

echo "==> Migraciones de base de datos"
node database/migrate.js

echo "==> Arranque: $*"
exec "$@"
