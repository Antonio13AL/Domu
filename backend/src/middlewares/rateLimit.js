// Límite de peticiones — global y específico de autenticación.

import { ipKeyGenerator, rateLimit } from "express-rate-limit";

import { loadEnv } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const { rateLimit: rateLimitEnv } = loadEnv();

/**
   * Límite global de la API (por IP y ventana), congelado.
 * @type {Readonly<{ windowMs: number, max: number }>}
 */
export const GLOBAL_RATE_LIMITS = Object.freeze({
  windowMs: rateLimitEnv.windowMs,
  max: rateLimitEnv.max,
});

/**
   * Límites congelados de autenticación, más estrictos.
 * @type {Readonly<{ windowMs: number, authMax: number }>}
 */
export const AUTH_RATE_LIMITS = Object.freeze({
  windowMs: rateLimitEnv.windowMs,
  authMax: rateLimitEnv.authMax,
});

/**
   * Fabricar un limitador con el formato de error del proyecto (en lugar de la respuesta por defecto de la librería).
 * @param {object} options - Opciones del limitador.
 * @param {number} options.windowMs - Ventana en milisegundos.
 * @param {number} options.max - Peticiones admitidas por ventana.
 * @param {string} options.message - Mensaje en español.
 * @param {(req: object) => string} options.keyGenerator - Clave.
 * @returns {Function} Middleware de Express.
 */
function createRateLimit({ windowMs, max, message, keyGenerator }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator,
    handler: (req, res, next) => next(AppError.rateLimited(message)),
  });
}

/** Limitador global de la API: `RATE_LIMIT_MAX` peticiones por IP en la ventana `RATE_LIMIT_WINDOW_MS`. */
export const globalRateLimit = createRateLimit({
  windowMs: GLOBAL_RATE_LIMITS.windowMs,
  max: GLOBAL_RATE_LIMITS.max,
  message: "Demasiadas peticiones. Inténtelo de nuevo más tarde.",
  keyGenerator: (req) => ipKeyGenerator(req.ip),
});

/** Limitador de `POST /auth/login` (IP + correo). */
export const loginRateLimit = createRateLimit({
  windowMs: AUTH_RATE_LIMITS.windowMs,
  max: AUTH_RATE_LIMITS.authMax,
  message: "Demasiados intentos de acceso. Inténtelo de nuevo en unos minutos.",
  keyGenerator: (req) => {
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    return `${ipKeyGenerator(req.ip)}|${email}`;
  },
});

/** Limitador de `POST /auth/register` (IP). */
export const registerRateLimit = createRateLimit({
  windowMs: AUTH_RATE_LIMITS.windowMs,
  max: AUTH_RATE_LIMITS.authMax,
  message: "Demasiadas peticiones de registro. Inténtelo de nuevo en unos minutos.",
  keyGenerator: (req) => ipKeyGenerator(req.ip),
});
