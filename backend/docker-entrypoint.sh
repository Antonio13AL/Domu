#!/bin/sh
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
