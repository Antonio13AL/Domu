// =============================================================
// Límite de peticiones — global y específico de autenticación.
// =============================================================
//
// Los límites NO se escriben aquí: se leen del entorno, que es
// donde ya estaban definidos (y validados por `env.js`):
//
//   · `RATE_LIMIT_WINDOW_MS` = 900000 (15 minutos)
//   · `RATE_LIMIT_MAX`       = 100    (peticiones por ventana e IP)
//   · `AUTH_RATE_LIMIT_MAX`  = 5      (intentos por ventana)
//
// Aplicación:
//
//   · **Global** (`RATE_LIMIT_MAX`) → montado en `app.use("/api/v1",
//     …)` antes de cualquier router: protege toda la API, también
//     los endpoints que no son de autenticación. Es el límite que
//     exige la checklist de seguridad del proyecto.
//   · `/auth/login`    → `authMax` intentos por IP + correo
//   · `/auth/register` → `authMax` intentos por IP
//
// El límite de login se agrupa también por correo para que un
// atacante no pueda fuerza-brutar una cuenta concreta desde muchas
// IPs, y para que una IP no bloquee a todos los usuarios legítimos
// detrás de él. Cada limitador lleva su propia tienda, así que el
// global, login y registro cuentan por separado.
//
// La tienda en memoria (`MemoryStore`) es suficiente para el MVP,
// que se despliega en una sola instancia de Node.
//
// Respuesta: `429 RATE_LIMITED` con el formato estándar
// (`{ status: "error", error: { code, message } }`), delegando en el
// `errorHandler` global.
// =============================================================

import { ipKeyGenerator, rateLimit } from "express-rate-limit";

import { loadEnv } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const { rateLimit: rateLimitEnv } = loadEnv();

/**
 * -----------------------------------------------------------------
 * Constante: GLOBAL_RATE_LIMITS
 * Propósito: límite global de la API (por IP y ventana), congelado.
 * @type {Readonly<{ windowMs: number, max: number }>}
 * -----------------------------------------------------------------
 */
export const GLOBAL_RATE_LIMITS = Object.freeze({
  windowMs: rateLimitEnv.windowMs,
  max: rateLimitEnv.max,
});

/**
 * -----------------------------------------------------------------
 * Constante: AUTH_RATE_LIMITS
 * Propósito: límites congelados de autenticación, más estrictos.
 * @type {Readonly<{ windowMs: number, authMax: number }>}
 * -----------------------------------------------------------------
 */
export const AUTH_RATE_LIMITS = Object.freeze({
  windowMs: rateLimitEnv.windowMs,
  authMax: rateLimitEnv.authMax,
});

/**
 * -----------------------------------------------------------------
 * Función: createRateLimit
 * Propósito: fabricar un limitador con el formato de error del
 * proyecto (en lugar de la respuesta por defecto de la librería).
 * @param {object} options - Opciones del limitador.
 * @param {number} options.windowMs - Ventana en milisegundos.
 * @param {number} options.max - Peticiones admitidas por ventana.
 * @param {string} options.message - Mensaje en español.
 * @param {(req: object) => string} options.keyGenerator - Clave.
 * @returns {Function} Middleware de Express.
 * -----------------------------------------------------------------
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

/**
 * Limitador global de la API: `RATE_LIMIT_MAX` peticiones por IP
 * en la ventana `RATE_LIMIT_WINDOW_MS`. Se aplica antes de montar
 * el router en `app.js`.
 */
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
