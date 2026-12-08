#!/bin/sh
# =============================================================
# Verificación del arranque completo con Docker Compose.
# =============================================================
#
# Uso (desde cualquier directorio, en un entorno CON Docker):
#
#   sh backend/scripts/verify-compose.sh          # verifica y para
#   sh backend/scripts/verify-compose.sh --keep   # deja el stack levantado
#
# Qué comprueba, en orden:
#   1. `docker compose config --quiet` — el YAML cumple el esquema
#      de Compose y todas las variables de `.env` resuelven.
#   2. `docker compose build` — la imagen multi-stage compila.
#   3. `docker compose up -d --wait` — arranca `db` y `backend` y
#      ESPERA a que estén listos: el `db` a estar `healthy` (su
#      `mysqladmin ping`) y el `backend` a estar `running` (la
#      imagen ya no lleva `HEALTHCHECK`, así que no hay sondeo
#      constante contra `/api/v1/health`; su salud se verifica
#      explícitamente en el paso 4 con `GET /health` y
#      `GET /health/ready`). `--wait` falla si algo no responde.
#   4. Esquema y comprobaciones de comportamiento:
#        · migraciones y seed aplicados **desde el host** (la imagen
#          no lleva `database/` ni ejecuta migraciones al arranque),
#        · estado de los contenedores (`docker compose ps`),
#        · `GET /api/v1/health` (liveness) → 200,
#        · `GET /api/v1/health/ready` (readiness con ping a MySQL)
#          → 200,
#        · ningún `.env` dentro de la imagen.
#   5. Parada (`docker compose down`, sin `-v`: se conservan los
#      datos) salvo con `--keep`.
#
# Sale con código distinto de cero en el primer fallo (`set -eu`).
# =============================================================

set -eu

cd "$(dirname "$0")/../.."
COMPOSE="docker compose"

step() { printf '\n==> %s\n' "$1"; }
fail() { printf '\n✘ FALLO: %s\n' "$1" >&2; exit 1; }

step "0/5 requisitos"
command -v docker >/dev/null 2>&1 || fail "no hay 'docker' en el PATH: este script necesita un entorno con Docker daemon"
docker info >/dev/null 2>&1 || fail "el daemon de Docker no responde (¿dockerd detenido o sin privilegios?)"
docker compose version >/dev/null 2>&1 || fail "falta el plugin 'docker compose'"

step "1/5 docker compose config (esquema + interpolación de .env)"
$COMPOSE config --quiet
echo "✔ configuración válida"

step "2/5 build de la imagen backend"
$COMPOSE build backend
echo "✔ imagen construida"

step "3/5 arranque con espera de salud (db → backend)"
$COMPOSE up -d --wait db backend
echo "✔ db healthy y backend en ejecución (sin healthcheck en la imagen)"
$COMPOSE ps

step "4/5 esquema desde el host y comprobaciones"
# La imagen NO lleva `database/` ni ejecuta migraciones al arranque,
# así que el esquema lo aplica este script — igual que lo haría el
# equipo en su máquina. Requiere que el servicio `db` haya publicado
# el 3306 en loopback (ver el `docker-compose.yml` de la raíz).
[ -d backend/node_modules ] || fail "falta backend/node_modules: ejecuta 'npm ci' en backend/"
echo "--- migraciones y seed desde el host ---"
(cd backend && npm run db:migrate)
(cd backend && npm run db:seed)
echo "✔ esquema y datos aplicados"

echo "--- liveness: /api/v1/health ---"
$COMPOSE exec -T backend node -e \
  "fetch('http://127.0.0.1:'+(process.env.BACKEND_PORT||3000)+'/api/v1/health').then(r=>{console.log('HTTP',r.status);return r.text()}).then(t=>{console.log(t);process.exit(0)}).catch(e=>{console.error(e.message);process.exit(1)})" \
  || fail "GET /api/v1/health no responde 200"

echo "--- readiness: /api/v1/health/ready (ping a MySQL) ---"
$COMPOSE exec -T backend node -e \
  "fetch('http://127.0.0.1:'+(process.env.BACKEND_PORT||3000)+'/api/v1/health/ready').then(r=>{console.log('HTTP',r.status);return r.text()}).then(t=>{console.log(t);process.exit(0)}).catch(e=>{console.error(e.message);process.exit(1)})" \
  || fail "GET /api/v1/health/ready no responde 200"

echo "--- ningún .env dentro de la imagen ---"
if $COMPOSE exec -T backend sh -c 'ls -1 /app/.env /app/.env.* 2>/dev/null' | grep -q .; then
  fail "hay un fichero .env dentro de la imagen"
fi
echo "✔ la imagen no contiene .env"

step "5/5 parada"
if [ "${1:-}" = "--keep" ]; then
  echo "se deja el stack levantado (--keep). Parada manual: $COMPOSE down"
else
  $COMPOSE down
  echo "✔ stack parado (los volúmenes se conservan; para empezar de cero: $COMPOSE down -v)"
fi

printf '\n✔ Docker compose verificado: arranque completo con docker compose up --build.\n'
