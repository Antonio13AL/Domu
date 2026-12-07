// =============================================================
// Middleware de CORS con allowlist estricta.
// =============================================================
//
// Solo se aceptan los orígenes declarados en `CORS_ORIGIN` (ya
// validados y normalizados por `env.js`: lista separada por comas,
// sin barra final y con protocolo http/https). Cualquier otro origen
// se rechaza devolviendo `false`, lo que omite
// `Access-Control-Allow-Origin`: el navegador bloquea la lectura de
// la respuesta y no hay cabeceras reflejadas que un atacante pueda
// explotar.
//
// **Excepción: el comodín `*`.** Si `CORS_ORIGIN` es `*` —opción
// explícita para desarrollo y pruebas multi-dispositivo, con el
// frontend desplegado en varios equipos a la vez— se admite
// cualquier origen. Una lista de orígenes reales se compara de
// forma exacta **igual que siempre**, de modo que el
// comportamiento en producción no cambia.
//
// Ajustes de esta política:
//   · Comparación exacta tras pasar a minúsculas: el esquema y el
//     host de un origen son insensibles a mayúsculas, de modo que
//     una variante de mayúsculas no se rechaza en silencio (y una
//     variante distinta sigue quedando fuera).
//   · `credentials: false` explícito: la API usa tokens JWT en la
//     cabecera `Authorization`, no cookies, así que no se emite
//     `Access-Control-Allow-Credentials` ni se admite el riesgo de
//     sitios con credenciales.
//   · `allowedHeaders` limitado a `Authorization` y `Content-Type`,
//     que son las únicas que la API acepta, y `methods` limitado a
//     los verbos realmente implementados (47 operaciones del
//     contrato).
//   · `exposedHeaders` con las cabeceras de cuota del rate limit
//     (`RateLimit`, `RateLimit-Policy`) para que el frontend pueda
//     reaccionar antes de recibir un 429.
//   · `maxAge: 600`: el preflight se cachea 10 minutos y las
//     peticiones `OPTIONS` no se repiten en cada llamada.
//   · Peticiones sin cabecera `Origin` (curl, healthchecks, llamadas
//     servidor a servidor) no son navegadores: se permiten.
//
// El middleware se construye en `app.js` en tiempo de arranque (y no
// en tiempo de importación) para que `loadEnv()` se ejecute después
// de que `server.js` haya validado el entorno: así un error de
// configuración sigue fallando con código claro y no dentro de
// Express.
// =============================================================

import cors from "cors";

import { loadEnv } from "../config/env.js";

/**
 * -----------------------------------------------------------------
 * Función: createCorsPolicy
 * Propósito: construir el middleware CORS con la allowlist cargada
 * desde las variables de entorno.
 * @param {object} [config] - Configuración opcional (para tests):
 *   por defecto se usa `loadEnv()`, así que en la aplicación el
 *   comportamiento es exactamente el de siempre.
 * @returns {Function} Middleware de CORS de Express.
 * -----------------------------------------------------------------
 */
export function createCorsPolicy(config = loadEnv()) {
  const { corsOrigins } = config;

  // Conjunto de referencia en minúsculas (ver cabecera).
  const allowedOrigins = new Set(
    corsOrigins.map((origin) => origin.trim().toLowerCase()),
  );

  return cors({
    origin(origin, callback) {
      // Comodín `*` configurado: se admite cualquier origen.
      // BORRAR EN PRODUCCIÓN
      if (allowedOrigins.has("*")) {
        callback(null, true);
        return;
      }

      // -----------------------------

      // Sin `Origin`: no es una petición de navegador.
      if (!origin) {
        callback(null, true);
        return;
      }

      // Origen fuera de la allowlist: `false` → sin cabeceras CORS.
      callback(null, allowedOrigins.has(origin.trim().toLowerCase()));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
    credentials: false,
    exposedHeaders: ["RateLimit", "RateLimit-Policy"],
    maxAge: 600,
    optionsSuccessStatus: 204,
  });
}
