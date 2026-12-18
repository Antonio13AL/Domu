import { fileURLToPath, URL } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // UN SOLO `.env`, en la RAÍZ del repositorio: de ahí salen
  // tanto el target del proxy (loadEnv, abajo) como las
  // `import.meta.env.VITE_*` del cliente (envDir, en el return).
  // Solo claves `VITE_*`; el resto de variables las usa Compose.
  const repoRoot = fileURLToPath(new URL("..", import.meta.url));
  const env = loadEnv(mode, repoRoot, "VITE_");

  // Destino del proxy `/api`: URL absoluta con esquema. Se normaliza para
  // tolerar valores sin `http://` (p. ej. `localhost:3000`) y con barra
  // final, y se valida para fallar con un mensaje claro si es basura.
  const rawHost = (env.VITE_BACKEND_HOST || "http://localhost:3000").trim();
  const backendUrl = `${/^[a-z][a-z0-9+.-]*:\/\//i.test(rawHost) ? "" : "http://"}${rawHost.replace(/\/+$/, "")}`;
  if (!URL.canParse(backendUrl)) {
    throw new Error(
      `VITE_BACKEND_HOST inválido: "${rawHost}". Usa una URL absoluta, p. ej. http://localhost:3000`
    );
  }

  return {
    plugins: [react(), svgr()],
    // Los `.env` viven en la raíz del repo (no en frontend/).
    envDir: repoRoot,
    cacheDir: join(tmpdir(), "domu-vite-cache"),
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      proxy: {
        // En desarrollo el cliente llama a `/api/v1/*`
        // (VITE_API_BASE_URL desde el .env de la raíz) y este
        // proxy lo reenvía al backend de VITE_BACKEND_HOST.
        "/api": {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      // Con vistas cargadas bajo demanda y suite en paralelo, el
      // presupuesto por defecto se queda corto en el primer
      // transform de un módulo.
      testTimeout: 15000,
      fsModuleCachePath: join(tmpdir(), "domu-vite-cache", "vitest"),
      setupFiles: ["./test/setup.js"],
      include: [
        "src/**/*.{test,spec}.{js,jsx}",
        "test/**/*.{test,spec}.{js,jsx}",
      ],
      // `e2e/**` es de Playwright y `test/e2e/**` del
      // runner de E2E dentro de `test/`; ninguno corre con Vitest.
      // `**/._*` descarta los ficheros AppleDouble que macOS crea sobre la carpeta compartida.
      exclude: ["node_modules/**", "e2e/**", "test/e2e/**", "test-results/**", "**/._*"],
      coverage: {
        provider: "v8",
        include: ["src/**/*.{js,jsx}"],
        exclude: ["test/**", "**/*.test.{js,jsx}", "**/*.spec.{js,jsx}"],
        reporter: ["text", "html", "lcov"],
      },
    },
  };
});
