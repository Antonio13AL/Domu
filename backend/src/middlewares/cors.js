// Middleware de CORS con allowlist estricta.

import cors from "cors";

import { loadEnv } from "../config/env.js";

/**
   * Construir el middleware CORS con la allowlist cargada desde las variables de entorno.
 * @param {object} [config] - Configuración opcional (para tests):
 *   por defecto se usa `loadEnv()`, así que en la aplicación el
 *   comportamiento es exactamente el de siempre.
 * @returns {Function} Middleware de CORS de Express.
 */
export function createCorsPolicy(config = loadEnv()) {
  const { corsOrigins } = config;

  // Conjunto de referencia en minúsculas (ver cabecera).
  const allowedOrigins = new Set(
    corsOrigins.map((origin) => origin.trim().toLowerCase()),
  );

  return cors({
    origin(origin, callback) {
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
