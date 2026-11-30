/**
 * Cliente HTTP centralizado de Domu.
 *
 * Sub-bloques cubiertos:
 *  - Base: `baseURL` desde `VITE_API_BASE_URL` (fallback `/api/v1`),
 *    cabeceras JSON, timeout de 15 000 ms con `AbortController`, cancelación
 *    externa mediante `signal` y composición de query params.
 *  - Autenticación: adjunta `Authorization: Bearer <token>` y, ante un
 *    `401`, dispara el cierre de sesión registrado por la aplicación.
 *  - Normalización: todo fallo sale como `ApiError` con
 *    `{ code, message, details, status }`, reutilizando el contrato de la API
 *    (`{ status: "error", error: { code, message, details } }`) y con códigos
 *    propios para red (`NETWORK_ERROR`), timeout (`TIMEOUT`), cancelación
 *    (`ABORTED`) y JSON inválido (`PARSE_ERROR`).
 *
 * El token no se lee directamente del store para evitar el ciclo de imports
 * `authStore` → módulo de API → `client` → `authStore`: el store se registra
 * con `registerAuthContext()` al arrancar la aplicación.
 *
 * Regla del proyecto: ninguna vista ni componente llama a `fetch` directamente;
 * todo pasa por estos helpers.
 */

/** Base URL de la API. En desarrollo Vite la resuelve con el proxy `/api`. */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

/** Timeout por defecto de toda petición (ms). */
export const DEFAULT_TIMEOUT_MS = 15000;

/**
 * Códigos de error admitidos por el cliente. Los siete primeros coinciden con
 * `ErrorCodes` del backend; los últimos describen fallos propios del cliente.
 * @type {Readonly<string[]>}
 */
export const API_ERROR_CODES = Object.freeze([
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'NETWORK_ERROR',
  'TIMEOUT',
  'ABORTED',
  'PARSE_ERROR',
  'HTTP_ERROR',
]);

/**
 * Error normalizado lanzado por el cliente HTTP.
 *
 * Todas las fallas (HTTP, red, timeout, cancelación o JSON inválido) salen
 * como esta clase, de modo que las vistas manejan un único tipo de error.
 */
export class ApiError extends Error {
  /**
   * @param {string} message - Mensaje en español listo para mostrar.
   * @param {Object} [options]
   * @param {string} [options.code] - Código normalizado (ver `API_ERROR_CODES`).
   * @param {number|null} [options.status] - Estado HTTP cuando procede.
   * @param {unknown} [options.details] - Detalle adicional (ej. campos de validación).
   * @param {unknown} [options.cause] - Error original, si existe.
   */
  constructor(message, { code = 'HTTP_ERROR', status = null, details = null, cause } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
    if (cause !== undefined) this.cause = cause;
  }
}

/**
 * Comprueba si un valor es un `ApiError` del cliente.
 *
 * @param {unknown} error - Valor a comprobar.
 * @returns {boolean} `true` si es un `ApiError`.
 */
export function isApiError(error) {
  return error instanceof ApiError;
}

/**
 * Mensajes en español usados cuando el servidor no sigue el contrato.
 * @type {Record<number, string>}
 */
const STATUS_FALLBACK = {
  400: 'La petición contiene datos no válidos.',
  401: 'Debe iniciar sesión para continuar.',
  403: 'No tiene permisos para realizar esta acción.',
  404: 'El recurso solicitado no existe.',
  409: 'Conflicto con el estado actual del recurso.',
  429: 'Demasiadas peticiones. Inténtelo de nuevo más tarde.',
};

/** Mensaje genérico para cualquier estado 5xx sin contrato. */
const SERVER_ERROR_FALLBACK = 'Se ha producido un error interno. Inténtelo de nuevo más tarde.';

/**
 * Deriva un código de negocio a partir del estado HTTP cuando el cuerpo no
 * sigue el contrato de errores de la API.
 *
 * @param {number} status - Estado HTTP.
 * @returns {string} Código normalizado.
 */
function codeFromStatus(status) {
  if (status === 400) return 'VALIDATION_ERROR';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'HTTP_ERROR';
}

/**
 * @typedef {Object} AuthContext
 * @property {() => string|null} getToken - Devuelve el JWT actual o `null`.
 * @property {() => void} onUnauthorized - Cierra la sesión ante un `401`
 *   (logout + redirección a `/login`, decisión de quien registra el contexto).
 */

/** Contexto de autenticación registrado por la aplicación. */
let authContext = null;

/**
 * Registra el proveedor de token y el manejador de `401` que usa el cliente.
 *
 * @param {AuthContext} context - Lectura de token y cierre de sesión.
 * @returns {() => void} Función para desregistrar (útil en tests).
 */
export function registerAuthContext(context) {
  authContext = context;
  return () => {
    authContext = null;
  };
}

/** Elimina el contexto de autenticación registrado (principalmente para tests). */
export function clearAuthContext() {
  authContext = null;
}

/**
 * Compone una cadena de query params a partir de un objeto.
 *
 * - `undefined`, `null` y `''` se omiten.
 * - Los arrays generan una clave repetida (`tags=a&tags=b`).
 * - `Date` se serializa en ISO 8601; el resto con `String(...)`.
 *
 * @param {Record<string, unknown>} [params] - Parámetros de consulta.
 * @param {boolean} [leadingQuestionMark=false] - Si debe incluir el `?` inicial.
 * @returns {string} Cadena lista para concatenar a la URL.
 */
export function buildQueryString(params = {}, leadingQuestionMark = false) {
  if (!params) return '';

  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;

    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item === undefined || item === null || item === '') return;
        search.append(key, item instanceof Date ? item.toISOString() : String(item));
      });
      return;
    }

    search.append(key, value instanceof Date ? value.toISOString() : String(value));
  });

  const query = search.toString();
  if (!query) return '';
  return leadingQuestionMark ? `?${query}` : query;
}

/**
 * Construye la URL final de una petición.
 *
 * @param {string} path - Ruta relativa al base URL (ej. `/issues`).
 * @param {Record<string, unknown>} [params] - Query params opcionales.
 * @returns {string} URL completa ya normalizada.
 */
export function buildUrl(path, params) {
  const normalizedPath = `/${path}`.replace(/^\/+/, '/');
  const base = API_BASE_URL.replace(/\/+$/, '');
  return `${base}${normalizedPath}${buildQueryString(params, true)}`;
}

/**
 * Combina el `signal` externo del llamante con el signal interno del timeout.
 *
 * @param {AbortSignal|null|undefined} externalSignal - Señal del componente.
 * @param {number} timeoutMs - Milisegundos de timeout.
 * @returns {{signal: AbortSignal, timedOut: () => boolean, cleanup: () => void}}
 */
function createTimeoutSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

/**
 * Crea el `ApiError` de una respuesta HTTP.
 *
 * Reutiliza `{ code, message, details }` cuando el cuerpo respeta el contrato
 * de la API y, si no, aplica un mensaje/código derivado del estado HTTP.
 *
 * @param {number} status - Código HTTP.
 * @param {unknown} payload - Cuerpo de la respuesta (JSON o texto).
 * @returns {ApiError} Error normalizado.
 */
function createApiError(status, payload) {
  const contract =
    payload && typeof payload === 'object' && payload.error && typeof payload.error === 'object'
      ? payload.error
      : null;

  const message =
    (typeof contract?.message === 'string' && contract.message) ||
    STATUS_FALLBACK[status] ||
    (status >= 500 ? SERVER_ERROR_FALLBACK : `La petición falló con estado ${status}.`);

  const code =
    (typeof contract?.code === 'string' && contract.code) || codeFromStatus(status);

  const details = contract && Object.hasOwn(contract, 'details') ? contract.details : null;

  return new ApiError(message, { code, status, details });
}

/**
 * Ejecuta una petición HTTP contra la API de Domu.
 *
 * @param {string} path - Ruta relativa (ej. `/issues/12`).
 * @param {Object} [options]
 * @param {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} [options.method='GET'] - Método HTTP.
 * @param {Record<string, unknown>} [options.params] - Query params.
 * @param {unknown} [options.body] - Cuerpo: se serializa a JSON salvo `FormData`/`Blob`/`string`.
 * @param {Record<string, string>} [options.headers] - Cabeceras adicionales.
 * @param {AbortSignal} [options.signal] - Señal externa de cancelación.
 * @param {number} [options.timeout=15000] - Timeout en milisegundos.
 * @param {boolean} [options.auth=true] - `false` en endpoints públicos (login, registro).
 * @returns {Promise<unknown>} Datos de la respuesta (`null` en respuestas sin cuerpo).
 * @throws {ApiError} Timeout, cancelación, red, JSON inválido o estado HTTP no exitoso.
 */
export async function request(path, options = {}) {
  const {
    method = 'GET',
    params,
    body,
    headers = {},
    signal: externalSignal,
    timeout = DEFAULT_TIMEOUT_MS,
    auth = true,
  } = options;

  const url = buildUrl(path, params);

  // `FormData` y `Blob` viajan sin cabecera `Content-Type`: la pone el navegador.
  const isFormDataLike =
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof Blob !== 'undefined' && body instanceof Blob);

  const finalHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  let payload = body;
  if (body !== undefined && body !== null && !isFormDataLike && typeof body !== 'string') {
    payload = JSON.stringify(body);
    finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json';
  }

  // Token Bearer cuando existe y el endpoint admite autenticación.
  if (auth && !finalHeaders.Authorization) {
    const token = authContext?.getToken?.();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
  }

  const { signal, timedOut, cleanup } = createTimeoutSignal(externalSignal, timeout);

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: finalHeaders,
      body: method === 'GET' || method === 'HEAD' ? undefined : payload,
      signal,
    });
  } catch (err) {
    if (timedOut()) {
      throw new ApiError(`La petición a ${path} superó el tiempo límite.`, {
        code: 'TIMEOUT',
        cause: err,
      });
    }
    if (err?.name === 'AbortError') {
      throw new ApiError(`La petición a ${path} fue cancelada.`, {
        code: 'ABORTED',
        cause: err,
      });
    }
    throw new ApiError(`No se pudo conectar con el servidor (${path}).`, {
      code: 'NETWORK_ERROR',
      cause: err,
    });
  } finally {
    cleanup();
  }

  // `204`/vacío → null, JSON → objeto, JSON inválido → PARSE_ERROR.
  const data = await parseResponseBody(response);

  // Sesión inválida o caducada → cierra la sesión antes de propagar.
  if (response.status === 401) {
    try {
      authContext?.onUnauthorized?.();
    } catch {
      // Un fallo al cerrar la sesión no debe enmascarar el error HTTP original.
    }
  }

  if (!response.ok) throw createApiError(response.status, data);

  // Defensa: un 2xx con cuerpo de error también se normaliza.
  if (data && typeof data === 'object' && data.status === 'error') {
    throw createApiError(response.status, data);
  }

  return data;
}

/**
 * Lee y parsea el cuerpo de la respuesta.
 *
 * @param {Response} response - Respuesta de `fetch`.
 * @returns {Promise<unknown>} `null` sin cuerpo, JSON parseado o texto.
 * @throws {ApiError} `PARSE_ERROR` si el cuerpo declara JSON y no lo es.
 */
async function parseResponseBody(response) {
  if (response.status === 204 || response.status === 205) return null;

  const contentType = response.headers.get('content-type') || '';
  const raw = await response.text();
  if (!raw) return null;

  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(raw);
    } catch (err) {
      throw new ApiError('La respuesta del servidor no contiene JSON válido.', {
        code: 'PARSE_ERROR',
        status: response.status,
        cause: err,
      });
    }
  }

  return raw;
}

/** GET con query params. */
export const get = (path, options = {}) => request(path, { ...options, method: 'GET' });

/** POST con cuerpo JSON. */
export const post = (path, body, options = {}) =>
  request(path, { ...options, method: 'POST', body });

/** PUT con cuerpo JSON. */
export const put = (path, body, options = {}) => request(path, { ...options, method: 'PUT', body });

/** PATCH con cuerpo JSON. */
export const patch = (path, body, options = {}) =>
  request(path, { ...options, method: 'PATCH', body });

/** DELETE sin cuerpo por defecto. */
export const del = (path, options = {}) => request(path, { ...options, method: 'DELETE' });

export default {
  request,
  get,
  post,
  put,
  patch,
  del,
  buildUrl,
  buildQueryString,
  registerAuthContext,
  clearAuthContext,
  ApiError,
  isApiError,
};
