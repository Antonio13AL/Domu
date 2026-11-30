import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext, isApiError, registerAuthContext } from '../src/api/client.js';
import { changePassword, getMe, login, register } from '../src/api/authApi.js';

/**
 * Tests del módulo `authApi` (`/auth`): registro, acceso, perfil y cambio de
 * contraseña, más la propagación de errores como `ApiError`.
 */

/** Cancela el contexto de auth entre tests para aislar `auth: false`. */
beforeEach(() => {
  clearAuthContext();
});

describe('authApi', () => {
  it('login llama a POST /auth/login sin Authorization y devuelve data', async () => {
    registerAuthContext({ getToken: () => 'token-123', onUnauthorized: () => {} });
    server.use(
      http.post('*/api/v1/auth/login', async ({ request: req }) => {
        expect(req.headers.get('authorization')).toBeNull();
        expect(await req.json()).toEqual({ email: 'a@b.es', password: 'secret12' });
        return envelope({ token: 'jwt', user: { id_user: 1 } });
      })
    );
    await expect(login({ email: 'a@b.es', password: 'secret12' })).resolves.toEqual({
      token: 'jwt',
      user: { id_user: 1 },
    });
  });

  it('register llama a POST /auth/register', async () => {
    server.use(http.post('*/api/v1/auth/register', () => envelope({ token: 'jwt', user: {} }, 201)));
    await expect(register({ name: 'Ana' })).resolves.toEqual({ token: 'jwt', user: {} });
  });

  it('getMe llama a GET /auth/me y devuelve usuario y comunidades', async () => {
    registerAuthContext({ getToken: () => 'token-123', onUnauthorized: () => {} });
    server.use(
      http.get('*/api/v1/auth/me', ({ request: req }) => {
        expect(req.headers.get('authorization')).toBe('Bearer token-123');
        return envelope({ user: { id_user: 1 }, communities: [] });
      })
    );
    await expect(getMe()).resolves.toEqual({ user: { id_user: 1 }, communities: [] });
  });

  it('changePassword llama a PATCH /auth/me/password', async () => {
    server.use(
      http.patch('*/api/v1/auth/me/password', async ({ request: req }) => {
        expect(await req.json()).toEqual({ current_password: 'a', new_password: 'b' });
        return envelope({ message: 'ok' });
      })
    );
    await expect(changePassword({ current_password: 'a', new_password: 'b' })).resolves.toEqual({
      message: 'ok',
    });
  });

  it('propaga el error del backend como ApiError', async () => {
    server.use(
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json(
          { status: 'error', error: { code: 'UNAUTHORIZED', message: 'Credenciales no válidas.' } },
          { status: 401 }
        )
      )
    );
    const error = await login({ email: 'a@b.es', password: 'mal' }).catch((err) => err);
    expect(isApiError(error)).toBe(true);
    expect(error.status).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
  });
});
