// Configuración de Vitest — Domu Backend.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    // Fija `NODE_ENV`/`DB_NAME` antes de que cada test importe
    // `src/app.js` (si se asigna en el cuerpo del test, el pool ya se
    // creó con la BD de desarrollo por el hoisting de los `import`).
    setupFiles: ["tests/setup-env.js"],
    // Reset único de `domu_test` antes de ejecutar todos los tests
    // (ver `tests/global-setup.js`).
    globalSetup: ["tests/global-setup.js"],
    // Todos los ficheros usan la misma base de datos de pruebas y el
    // mismo servidor: se ejecutan en serie para que los resets y las
    // escrituras no se pisen.
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,

    // -----------------------------------------------------------
    // Cobertura — umbral mínimo (`npm run test:coverage`).
    //
    // El umbral vive AQUÍ y no en el workflow para que sea la única
    // fuente de verdad: falla igual en local que en CI (`OPS-03` /
    // `B5.3c`), y no hay dos sitios que mantener.
    //
    // Cifras de referencia (2026-12-07): global 83,46 % stmts ·
    // 77,17 % branch · 84,66 % funcs · 84,13 % lines; `services`
    // 87,48 % y `controllers` 87,40 % de statements.
    //
    // · **Global ≥ 80 %** en statements, lines y functions: es la
    //   meta documentada en `QA-01`/`B4.1d` y deja ~4 puntos de
    //   margen, así que una regresión puntual lo detecta sin ser
    //   frágil.
    // · **`branches` global ≥ 75 %**: es la métrica más baja
    //   (77,17 %). Fijarle 80 % haría fallar la suite hoy.
    // · **`src/services/**` y `src/controllers/**` ≥ 80 %**: es
    //   literalmente el criterio de cierre de `QA-01`. Se añade
    //   además del global porque un total alto podría enmascarar la
    //   caída de estas dos capas si suben otras (p. ej. `models`,
    //   que está en 91,85 %).
    // -----------------------------------------------------------
    coverage: {
      provider: "v8",
      thresholds: {
        statements: 80,
        lines: 80,
        functions: 80,
        branches: 75,
        "src/services/**": { statements: 80, lines: 80 },
        "src/controllers/**": { statements: 80, lines: 80 },
      },
    },
  },
});
