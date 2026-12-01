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
  it('omite valores vacíos y repite las claves de los arrays', () => {
    expect(buildQueryString({ page: 2, q: '', tag: null, sort: undefined })).toBe('page=2');
    expect(buildQueryString({ status: ['OPEN', 'CLOSED'] })).toBe('status=OPEN&status=CLOSED');
  });

  it('concatena base, ruta y query params normalizando barras', () => {
    expect(buildUrl('issues', { page: 2 })).toBe('/api/v1/issues?page=2');
    expect(buildUrl('/issues')).toBe('/api/v1/issues');
  });
});

describe('request', () => {
  it('serializa el cuerpo a JSON con cabeceras y parsea la respuesta', async () => {
    server.use(
      http.post('*/api/v1/issues', async ({ request: req }) => {
        expect(req.headers.get('accept')).toBe('application/json');
        expect(req.headers.get('content-type')).toContain('application/json');
        expect(await req.json()).toEqual({ title: 'Fuga' });
        return HttpResponse.json({ status: 'success', data: { id: 1 } }, { status: 201 });
      })
    );

    await expect(post('/issues', { title: 'Fuga' })).resolves.toEqual({
      status: 'success',
      data: { id: 1 },
    });
  });

  it('adjunta Authorization Bearer cuando hay token registrado', async () => {
    registerAuthContext({ getToken: () => 'token-123', onUnauthorized: () => {} });

    server.use(
      http.get('*/api/v1/issues', ({ request: req }) => {
        expect(req.headers.get('authorization')).toBe('Bearer token-123');
        return HttpResponse.json({ status: 'success', data: { issues: [] } });
      })
    );

    await get('/issues');
  });

  it('cierra la sesión ante un 401 y propaga el error', async () => {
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

    await expect(get('/issues')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'UNAUTHORIZED',
      status: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('normaliza el timeout con el código TIMEOUT', async () => {
    server.use(
      http.get('*/api/v1/issues', async () => {
        await delay(200);
        return HttpResponse.json({ status: 'success', data: { issues: [] } });
      })
    );

    const error = await get('/issues', { timeout: 30 }).catch((err) => err);

    expect(error).toMatchObject({ code: 'TIMEOUT', status: null });
    expect(error.message).toContain('tiempo límite');
  });

  it('normaliza un fallo de red con el código NETWORK_ERROR', async () => {
    server.use(http.get('*/api/v1/issues', () => HttpResponse.error()));

    const error = await get('/issues').catch((err) => err);

    expect(error).toMatchObject({ code: 'NETWORK_ERROR', status: null });
    expect(error.message).toContain('conectar');
  });

  it('distingue la cancelación externa con el código ABORTED', async () => {
    server.use(
      http.get('*/api/v1/issues', () =>
        HttpResponse.json({ status: 'success', data: { issues: [] } })
      )
    );
    const controller = new AbortController();
    controller.abort();

    const error = await get('/issues', { signal: controller.signal }).catch((err) => err);

    expect(error).toMatchObject({ code: 'ABORTED', status: null });
    expect(error.message).toContain('cancelada');
  });
});

describe('normalización de errores', () => {
  it('traduce el contrato del backend a ApiError con code, message, details y status', async () => {
    server.use(
      http.get('*/api/v1/issues/99', () =>
        HttpResponse.json(
          {
            status: 'error',
            error: {
              code: 'NOT_FOUND',
              message: 'La incidencia solicitada no existe.',
              details: null,
            },
          },
          { status: 404 }
        )
      )
    );

    const error = await get('/issues/99').catch((err) => err);

    expect(isApiError(error)).toBe(true);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
      message: 'La incidencia solicitada no existe.',
      details: null,
    });
  });
});
