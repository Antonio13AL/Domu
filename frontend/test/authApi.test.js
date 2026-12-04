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
  // Endpoint público: se invoca con auth:false, por eso la petición no lleva Bearer.
  it('login llama a POST /auth/login sin Authorization y devuelve data', async () => {
    // Se registra un token a propósito: si login lo enviara, el propio handler lo delataría.
    registerAuthContext({ getToken: () => 'token-123', onUnauthorized: () => {} });
    server.use(
      // El falso backend valida la petición ANTES de responder: cabecera ausente y cuerpo exacto.
      http.post('*/api/v1/auth/login', async ({ request: req }) => {
        expect(req.headers.get('authorization')).toBeNull();
        expect(await req.json()).toEqual({ email: 'a@b.es', password: 'secret12' });
        return envelope({ token: 'jwt', user: { id_user: 1 } });
      })
    );
    // El sobre { status, data } lo deshace el cliente: el módulo devuelve el contenido de data.
    await expect(login({ email: 'a@b.es', password: 'secret12' })).resolves.toEqual({
      token: 'jwt',
      user: { id_user: 1 },
    });
  });

  // Registro público y sin token; se valida método, ruta y que `data` llegue desnudo.
  it('register llama a POST /auth/register', async () => {
    // El alta responde 201 como en el backend real; el módulo no debe condicionar el resultado al status.
    server.use(http.post('*/api/v1/auth/register', () => envelope({ token: 'jwt', user: {} }, 201)));
    await expect(register({ name: 'Ana' })).resolves.toEqual({ token: 'jwt', user: {} });
  });

  // Devuelve { user, communities }: es la fuente de datos de la hidratación del authStore.
  it('getMe llama a GET /auth/me y devuelve usuario y comunidades', async () => {
    // Contexto con token: /auth/me sí debe viajar con la cabecera Authorization.
    registerAuthContext({ getToken: () => 'token-123', onUnauthorized: () => {} });
    server.use(
      http.get('*/api/v1/auth/me', ({ request: req }) => {
        // La comprobación ocurre dentro del handler: verifica el viaje de ida completo, no el resultado.
        expect(req.headers.get('authorization')).toBe('Bearer token-123');
        return envelope({ user: { id_user: 1 }, communities: [] });
      })
    );
    // Esta forma exacta { user, communities } es la que consume hydrate() del authStore.
    await expect(getMe()).resolves.toEqual({ user: { id_user: 1 }, communities: [] });
  });

  // Cambio de contraseña con sesión: viaja con el Bearer que registra el cliente.
  it('changePassword llama a PATCH /auth/me/password', async () => {
    server.use(
      http.patch('*/api/v1/auth/me/password', async ({ request: req }) => {
        // Claves del contrato PasswordChangeRequest: no se renombran ni se envuelven en cliente.
        expect(await req.json()).toEqual({ current_password: 'a', new_password: 'b' });
        return envelope({ message: 'ok' });
      })
    );
    await expect(changePassword({ current_password: 'a', new_password: 'b' })).resolves.toEqual({
      message: 'ok',
    });
  });

  // Un 4xx del backend no se silencia: sale como ApiError con status y details.
  it('propaga el error del backend como ApiError', async () => {
    server.use(
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json(
          { status: 'error', error: { code: 'UNAUTHORIZED', message: 'Credenciales no válidas.' } },
          { status: 401 }
        )
      )
    );
    // Se captura el rechazo en lugar de dejarlo fallar el test: lo que interesa es inspeccionarlo.
    const error = await login({ email: 'a@b.es', password: 'mal' }).catch((err) => err);
    expect(isApiError(error)).toBe(true);
    // status + code + message son el triple que usan las vistas para decidir qué mostrar.
    expect(error.status).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
  });
});
