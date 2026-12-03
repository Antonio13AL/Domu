// =============================================================
// Entorno de los tests — se ejecuta ANTES de cada fichero de test.
// =============================================================
//
// Los ficheros de test importan `src/app.js`, que a su vez importa
// `src/config/env.js` y construye el pool en `src/config/database.js`
// al evaluarse. Como los `import` se hoistean, cualquier asignación a
// `process.env` escrita en el cuerpo del test llega **después** de que
// el pool ya se haya creado con el `DB_NAME` del `.env` (la base de
// desarrollo), de modo que los tests acababan escribiendo en `domu`.
//
// Este módulo lo registra Vitest en `test.setupFiles`
// (`vitest.config.js`), que se ejecuta antes de cargar el fichero de
// test y, por tanto, antes de que se cree el pool. Así todos los tests
// apuntan a `DB_TEST_NAME` (`domu_test`) sin repetir la asignación en
// cada fichero.
// =============================================================

import dotenv from "dotenv";

// El .env se carga aquí —y no dentro del test— para que la comparación
// de nombres de más abajo lea el entorno real ya montado.
// Mismas variables que `src/config/env.js`; no pisa las ya definidas.
dotenv.config({ quiet: true });

// Único nombre de la BD de pruebas para todo el proceso: si el .env no
// define DB_TEST_NAME, se usa el mismo default que global-setup.js.
const testDatabase = process.env.DB_TEST_NAME ?? "domu_test";

// Trampa de entorno: si ambos nombres coinciden, la suite borraría la
// base de desarrollo. Se aborta aquí, antes de que exista un solo test.
if (testDatabase === process.env.DB_NAME) {
  throw new Error(
    `DB_TEST_NAME no puede coincidir con DB_NAME ("${testDatabase}"): los tests ` +
      "borrarían la base de datos de desarrollo. Revisa `backend/.env`.",
  );
}

// Orden crítico: esto va ANTES de que cualquier import de `src/app.js`
// construya el pool de conexiones (los imports se hoistean, ver cabecera).
process.env.NODE_ENV = "test";
process.env.DB_NAME = testDatabase;

// Como setupFiles corre antes de cada fichero de test, un caso que baje
// su propio límite (para probar el 429) no arrastra al siguiente.
// Límite global de peticiones: la suite dispara decenas de
// peticiones desde la misma IP (127.0.0.1) y con el
// `RATE_LIMIT_MAX` de `.env` (100) se agotaría el presupuesto,
// produciendo 429 espurios. Se sube SOLO en test: el middleware
// sigue montado y activo, de modo que cualquier caso puede bajar su
// propio límite (o usar `resetKey`) y comprobar el 429.
process.env.RATE_LIMIT_MAX = "100000";
