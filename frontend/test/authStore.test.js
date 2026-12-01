import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from './server.js';
import { useAuthStore } from '../src/stores/authStore.js';

/** Pruebas: hidratación contra /auth/me, roles y sesión inválida. */

const NEIGHBOR = {
  id_user: 7,
  name: 'Ana',
  surname: 'López',
  email: 'ana@example.com',
  phone: null,
  role: 'NEIGHBOR',
  id_community: 3,
  housing: '4-B',
};

const PRESIDENT = { ...NEIGHBOR, id_user: 8, role: 'PRESIDENT' };

/** Reinicia la tienda a un estado conocido antes de cada test. */
function resetStore(overrides = {}) {
  useAuthStore.setState({
    user: null,
    token: null,
    status: 'idle',
    error: null,
    isHydrating: false,
    ...overrides,
  });
}

beforeEach(() => {
  resetStore();
});

describe('authStore.hydrate', () => {
  it('sin token no llama a la API y deja la tienda en idle', async () => {
    let called = false;
    server.use(
      http.get('*/api/v1/auth/me', () => {
        called = true;
        return HttpResponse.json({ status: 'success', data: { user: NEIGHBOR, communities: [] } });
      })
    );

    const user = await useAuthStore.getState().hydrate();

    expect(called).toBe(false);
    expect(user).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'idle',
      isHydrating: false,
      error: null,
    });
  });

  it('con token válido actualiza el usuario y fija authenticated', async () => {
    resetStore({ token: 'token-valido' });
    let hydratingDuringCall = false;

    server.use(
      http.get('*/api/v1/auth/me', () => {
        hydratingDuringCall = useAuthStore.getState().isHydrating;
        return HttpResponse.json({
          status: 'success',
          data: { user: NEIGHBOR, communities: [] },
        });
      })
    );

    const user = await useAuthStore.getState().hydrate();

    expect(hydratingDuringCall).toBe(true);
    expect(user).toEqual(NEIGHBOR);
    expect(useAuthStore.getState()).toMatchObject({
      user: NEIGHBOR,
      token: 'token-valido',
      status: 'authenticated',
      isHydrating: false,
      error: null,
    });
  });

  it('con token inválido (401) purga la sesión', async () => {
    resetStore({ token: 'token-caducado', user: NEIGHBOR, status: 'authenticated' });

    server.use(
      http.get('*/api/v1/auth/me', () =>
        HttpResponse.json(
          {
            status: 'error',
            error: { code: 'UNAUTHORIZED', message: 'Token inválido.', details: null },
          },
          { status: 401 }
        )
      )
    );

    const user = await useAuthStore.getState().hydrate();

    expect(user).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      token: null,
      status: 'idle',
      error: null,
      isHydrating: false,
    });
  });

  it('ante un fallo de red conserva la sesión y publica el error sin lanzar', async () => {
    resetStore({ token: 'token-valido', user: NEIGHBOR, status: 'authenticated' });
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.error()));

    const user = await useAuthStore.getState().hydrate();

    expect(user).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      token: 'token-valido',
      user: NEIGHBOR,
      status: 'authenticated',
      isHydrating: false,
    });
    expect(useAuthStore.getState().error).toMatch(/conectar|servidor/i);
  });

  it('con token pero sin usuario, un fallo de red deja status idle', async () => {
    resetStore({ token: 'token-valido' });
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.error()));

    const user = await useAuthStore.getState().hydrate();

    expect(user).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      token: 'token-valido',
      user: null,
      status: 'idle',
      isHydrating: false,
    });
    expect(useAuthStore.getState().error).toMatch(/conectar|servidor/i);
  });
});

describe('authStore roles', () => {
  it('isAuthenticated refleja la presencia de token', () => {
    expect(useAuthStore.getState().isAuthenticated()).toBe(false);

    resetStore({ token: 'token-valido', user: NEIGHBOR });

    expect(useAuthStore.getState().isAuthenticated()).toBe(true);
  });

  it('hasRole compara el rol del usuario, individual o en lista', () => {
    resetStore({ token: 't', user: NEIGHBOR });

    expect(useAuthStore.getState().hasRole('NEIGHBOR')).toBe(true);
    expect(useAuthStore.getState().hasRole('PRESIDENT')).toBe(false);
    expect(useAuthStore.getState().hasRole(['NEIGHBOR', 'PRESIDENT'])).toBe(true);

    resetStore({ token: 't', user: PRESIDENT });

    expect(useAuthStore.getState().hasRole('PRESIDENT')).toBe(true);
    expect(useAuthStore.getState().hasRole(['NEIGHBOR'])).toBe(false);
  });

  it('hasRole es false sin usuario autenticado', () => {
    expect(useAuthStore.getState().hasRole('NEIGHBOR')).toBe(false);
    expect(useAuthStore.getState().hasRole(['NEIGHBOR', 'PRESIDENT'])).toBe(false);
  });
});
