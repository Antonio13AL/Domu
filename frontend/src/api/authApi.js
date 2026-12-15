/**
 * Módulo de autenticación de la API de Domu (`/auth`).
 *
 * Expone las cuatro operaciones de sesión del backend como
 * funciones `async` con JSDoc de contrato. Todas devuelven el contenido de
 * `data` (el cliente ya entrega el sobre `{ status, data }`), de modo que
 * las vistas y stores consumen objetos llanos.
 *
 * Los endpoints de registro y acceso son públicos: se invocan con
 * `auth: false` para no adjuntar un `Authorization: Bearer` caducado.
 *
 * Regla del proyecto: ninguna vista ni componente llama a `fetch`
 * directamente; toda petición pasa por `client.js`.
 */
import { get, patch, post } from './client.js';

/**
 * Crea una cuenta vinculada a la comunidad del `invite_code`
 * (**obligatorio**: sin él el backend responde `400`).
 *
 * @param {{name: string, surname: string, email: string, password: string, phone?: string|null, invite_code: string|null}} credentials
 *   Cuerpo `RegisterRequest`: `additionalProperties: false`, contraseña ≥ 8 caracteres.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{token: string, user: object}>} Token JWT y usuario seguro (sin `password`).
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `CONFLICT` (409) o `RATE_LIMITED` (429).
 */
export async function register(credentials, options = {}) {
  const { data } = await post('/auth/register', credentials, { ...options, auth: false });
  return data;
}

/**
 * Inicia sesión con correo y contraseña.
 *
 * @param {{email: string, password: string}} credentials - Cuerpo `LoginRequest`.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{token: string, user: object}>} Token JWT (caduca en 8 h) y usuario seguro.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401) o `RATE_LIMITED` (429).
 */
export async function login(credentials, options = {}) {
  const { data } = await post('/auth/login', credentials, { ...options, auth: false });
  return data;
}

/**
 * Devuelve el perfil del usuario autenticado (hidratación del `authStore`).
 *
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{user: object, communities: object[]}>} Usuario seguro y comunidades a las que pertenece.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401) si el token es inválido o está caducado.
 */
export async function getMe(options = {}) {
  const { data } = await get('/auth/me', options);
  return data;
}

/**
 * Cambia la contraseña del usuario autenticado.
 *
 * @param {{current_password: string, new_password: string}} passwords
 *   Cuerpo `PasswordChangeRequest`: la nueva debe ser distinta de la actual.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{message: string}>} Confirmación en español para mostrar al usuario.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400) o `UNAUTHORIZED` (401).
 */
export async function changePassword(passwords, options = {}) {
  const { data } = await patch('/auth/me/password', passwords, options);
  return data;
}

/**
 * Edita los datos personales del usuario autenticado
 * (`updateProfile`): nombre, apellidos, correo y teléfono.
 *
 * Debe venir al menos un campo; `phone` vacío o `null` lo limpia.
 * Cualquier otro campo (`role`, `housing`, `id_community`,
 * `password`…) responde 400. Devuelve el perfil completo con la
 * misma forma que `GET /auth/me`.
 *
 * @param {{name?: string, surname?: string, email?: string, phone?: string|null}} changes
 *   Cuerpo `ProfileUpdateRequest`: al menos un campo.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{user: object, communities: object[]}>} Perfil actualizado (forma de `getMe`).
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401),
 *   `CONFLICT` (409) si el correo ya pertenece a otra cuenta o `RATE_LIMITED` (429).
 */
export async function updateMe(changes, options = {}) {
  const { data } = await patch('/auth/me', changes, options);
  return data;
}
