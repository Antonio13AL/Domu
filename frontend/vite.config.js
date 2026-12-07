import { fileURLToPath, URL } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Solo claves `VITE_*`: se leen de `.env*` y del propio entorno.
  const env = loadEnv(mode, process.cwd(), "VITE_");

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
    plugins: [react()],
    cacheDir: join(tmpdir(), "domu-vite-cache"),
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      proxy: {
        // En desarrollo el cliente llama a `/api/v1/*` (VITE_API_BASE_URL,
        // relativa) y este proxy lo reenvía al backend de VITE_BACKEND_HOST.
        "/api": {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      fsModuleCachePath: join(tmpdir(), "domu-vite-cache", "vitest"),
      setupFiles: ["./test/setup.js"],
      include: [
        "src/**/*.{test,spec}.{js,jsx}",
        "test/**/*.{test,spec}.{js,jsx}",
      ],
      // `**/._*` descarta los ficheros AppleDouble que macOS crea sobre la carpeta compartida.
      exclude: ["node_modules/**", "e2e/**", "test-results/**", "**/._*"],
      coverage: {
        provider: "v8",
        include: ["src/**/*.{js,jsx}"],
        exclude: ["test/**", "**/*.test.{js,jsx}", "**/*.spec.{js,jsx}"],
        reporter: ["text", "html", "lcov"],
      },
    },
  };
});
