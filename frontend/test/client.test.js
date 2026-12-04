import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse, delay } from 'msw';
import { server } from './server.js';
import {
  ApiError,
  buildQueryString,
  buildUrl,
  clearAuthContext,
  get,
  isApiError,
  post,
  registerAuthContext,
} from '../src/api/client.js';

/**
 * Núcleo de pruebas del cliente: URL/params, autenticación
 * y normalización de errores.
 */

beforeEach(() => {
  clearAuthContext();
});

describe('construcción de URL', () => {
  // Núcleo de buildQueryString: los arrays se repiten como claves y los vacíos se descartan.
  it('omite valores vacíos y repite las claves de los arrays', () => {
    // Varios descartes en una sola llamada: vacío, null y undefined.
    expect(buildQueryString({ page: 2, q: '', tag: null, sort: undefined })).toBe('page=2');
    // Los arrays se expanden como claves repetidas, el formato que espera la API.
    expect(buildQueryString({ status: ['OPEN', 'CLOSED'] })).toBe('status=OPEN&status=CLOSED');
  });

  // La base nunca lleva doble barra ni rompe el esquema https:// de la URL.
  it('concatena base, ruta y query params normalizando barras', () => {
    // Ruta relativa: se le antepone el base URL con la query ya montada.
    expect(buildUrl('issues', { page: 2 })).toBe('/api/v1/issues?page=2');
    // Una ruta que ya empieza por / no debe producir una doble barra.
    expect(buildUrl('/issues')).toBe('/api/v1/issues');
  });
});

describe('request', () => {
  // Cabeceras + serialización del cuerpo + parseo: el ciclo completo de una petición.
  it('serializa el cuerpo a JSON con cabeceras y parsea la respuesta', async () => {
    server.use(
      http.post('*/api/v1/issues', async ({ request: req }) => {
        // Cabecera que el cliente envía en toda petición.
        expect(req.headers.get('accept')).toBe('application/json');
        expect(req.headers.get('content-type')).toContain('application/json');
        // El objeto se serializa a JSON dentro del cliente, antes de salir.
        expect(await req.json()).toEqual({ title: 'Fuga' });
        return HttpResponse.json({ status: 'success', data: { id: 1 } }, { status: 201 });
      })
    );

    // Devuelve el sobre completo { status, data } tal como llega del servidor.
    await expect(post('/issues', { title: 'Fuga' })).resolves.toEqual({
      status: 'success',
      data: { id: 1 },
    });
  });

  // El token sale del contexto registrado en vez de un import directo del store (sin ciclo).
  it('adjunta Authorization Bearer cuando hay token registrado', async () => {
    // Contexto inyectado: el cliente no importa el store y así se evita el ciclo de imports.
    registerAuthContext({ getToken: () => 'token-123', onUnauthorized: () => {} });

    server.use(
      http.get('*/api/v1/issues', ({ request: req }) => {
        // La cabecera se comprueba en el servidor simulado, en el viaje de ida.
        expect(req.headers.get('authorization')).toBe('Bearer token-123');
        return HttpResponse.json({ status: 'success', data: { issues: [] } });
      })
    );

    await get('/issues');
  });

  // El 401 cierra la sesión ANTES de lanzar el error a la vista.
  it('cierra la sesión ante un 401 y propaga el error', async () => {
    // Espía que representa al logout que registra main.jsx.
    const onUnauthorized = vi.fn();
    registerAuthContext({ getToken: () => 'caducado', onUnauthorized });

    server.use(
      http.get('*/api/v1/issues', () =>
        HttpResponse.json(
          { status: 'error', error: { code: 'UNAUTHORIZED', message: 'Sesión caducada.' } },
          { status: 401 }
        )
      )
    );

    // Sí se rechaza: el error llega a quien llamó, después de cerrar la sesión.
    await expect(get('/issues')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'UNAUTHORIZED',
      status: 401,
    });
    // La sesión se cerró exactamente una vez, no una por intento.
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  // El timeout aborta internamente y se distingue de un verdadero error de red.
  it('normaliza el timeout con el código TIMEOUT', async () => {
    server.use(
      http.get('*/api/v1/issues', async () => {
        // La respuesta tarda más que el timeout de 30 ms configurado en la llamada.
        await delay(200);
        return HttpResponse.json({ status: 'success', data: { issues: [] } });
      })
    );

    const error = await get('/issues', { timeout: 30 }).catch((err) => err);

    // Sin status porque nunca llegó una respuesta HTTP.
    expect(error).toMatchObject({ code: 'TIMEOUT', status: null });
    expect(error.message).toContain('tiempo límite');
  });

  // Sin conexión: código NETWORK_ERROR conservando el error original en `cause`.
  it('normaliza un fallo de red con el código NETWORK_ERROR', async () => {
    // HttpResponse.error() simula una conexión rechazada por la red.
    server.use(http.get('*/api/v1/issues', () => HttpResponse.error()));

    const error = await get('/issues').catch((err) => err);

    expect(error).toMatchObject({ code: 'NETWORK_ERROR', status: null });
    // Mensaje en español, listo para pintarlo en un ErrorState.
    expect(error.message).toContain('conectar');
  });

  // Cancelación externa del llamante: no debe interpretarse como un fallo de la API.
  it('distingue la cancelación externa con el código ABORTED', async () => {
    server.use(
      http.get('*/api/v1/issues', () =>
        HttpResponse.json({ status: 'success', data: { issues: [] } })
      )
    );
    const controller = new AbortController();
    // Se aborta ANTES de la llamada: el fetch ni siquiera llega a emitirse.
    controller.abort();

    const error = await get('/issues', { signal: controller.signal }).catch((err) => err);

    // Cancelación del llamante: se distingue de un fallo real de la API.
    expect(error).toMatchObject({ code: 'ABORTED', status: null });
    expect(error.message).toContain('cancelada');
  });
});

describe('normalización de errores', () => {
  // Contrato de error del backend: { status, error: { code, message, details } }.
  it('traduce el contrato del backend a ApiError con code, message, details y status', async () => {
    server.use(
      http.get('*/api/v1/issues/99', () =>
        HttpResponse.json(
          {
            status: 'error',
            error: {
              code: 'NOT_FOUND',
              message: 'La incidencia solicitada no existe.',
              // details se conserva aunque venga null: forma parte del contrato.
              details: null,
            },
          },
          { status: 404 }
        )
      )
    );

    // Se captura el rechazo para inspeccionar la forma completa del error.
    const error = await get('/issues/99').catch((err) => err);

    expect(isApiError(error)).toBe(true);
    // Comprobación de tipo: una vista podría resolver por instanceof.
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
      message: 'La incidencia solicitada no existe.',
      details: null,
    });
  });
});
