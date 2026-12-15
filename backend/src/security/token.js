// Firma y verificación de JWT.

import jwt from "jsonwebtoken";

import { loadEnv } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

/**
   * Firmar un token de sesión para un usuario.
 * @param {object} input - Datos del usuario.
 * @param {number | string} input.userId - Identificador (`sub`).
 * @param {string} input.role - Rol del usuario (`NEIGHBOR`|`PRESIDENT`).
 * @returns {string} Token JWT firmado.
 */
export function signToken({ userId, role }) {
  if ((typeof userId !== "number" && typeof userId !== "string") || String(userId).length === 0) {
    throw new TypeError("signToken requiere un userId.");
  }
  if (typeof role !== "string" || role.length === 0) {
    throw new TypeError("signToken requiere un role.");
  }

  const { jwt: jwtConfig } = loadEnv();

  // `subject` coloca el id en `sub`; `expiresIn` añade `exp` y el
  // propio jsonwebtoken registra `iat`.
  return jwt.sign({ role }, jwtConfig.secret, {
    subject: String(userId),
    expiresIn: jwtConfig.expiresIn,
  });
}

/**
   * Verificar firma y caducidad de un token y devolver su payload.
 * @param {string} token - Token recibido en `Authorization`.
 * @returns {{ sub: string, role: string, iat: number, exp: number }}
 * Payload verificado.
 */
export function verifyToken(token) {
  if (typeof token !== "string" || token.trim().length === 0) {
    throw AppError.unauthorized("El token de autenticación no es válido.");
  }

  const { jwt: jwtConfig } = loadEnv();

  let payload;
  try {
    payload = jwt.verify(token, jwtConfig.secret);
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw AppError.unauthorized("El token de autenticación ha expirado. Inicie sesión de nuevo.");
    }
    // `JsonWebTokenError`, `NotBeforeError` y cualquier otro fallo
    // de verificación: mismo mensaje, sin detalles internos.
    throw AppError.unauthorized("El token de autenticación no es válido.");
  }

  if (!payload || typeof payload.sub !== "string" || payload.sub.length === 0) {
    throw AppError.unauthorized("El token de autenticación no es válido.");
  }

  return payload;
}
