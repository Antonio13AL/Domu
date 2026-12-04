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
  // Sin token no debe gastarse una llamada a /auth/me en el arranque de la aplicación.
  it('sin token no llama a la API y deja la tienda en idle', async () => {
    // Bandera del handler: si hydrate llegara a llamar a /auth/me se pondría en true.
    let called = false;
    server.use(
      http.get('*/api/v1/auth/me', () => {
        called = true;
        return HttpResponse.json({ status: 'success', data: { user: NEIGHBOR, communities: [] } });
      })
    );

    // hydrate devuelve el usuario en el camino de éxito y null en los de fallo.
    const user = await useAuthStore.getState().hydrate();

    // Prueba negativa: ninguna petición salió hacia la API.
    expect(called).toBe(false);
    expect(user).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'idle',
      isHydrating: false,
      error: null,
    });
  });

  // El flag isHydrating se observa DURANTE la llamada, no solo al terminar.
  it('con token válido actualiza el usuario y fija authenticated', async () => {
    resetStore({ token: 'token-valido' });
    // Se captura el estado DEL PROPIO handler, mientras la petición sigue en vuelo.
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

    // Ante 401 no se propaga el error: se purga token, usuario y estado.
    const user = await useAuthStore.getState().hydrate();

    // Demuestra que el flag sube durante la llamada y baja al terminar.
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

  // 401 = token caducado o cuenta desactivada: la sesión se purga por completo.
  it('con token inválido (401) purga la sesión', async () => {
    // Estado de partida: sesión aparentemente válida en memoria.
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

  // Un fallo transitorio (red/5xx) no debe borrar una sesión persistida válida.
  it('ante un fallo de red conserva la sesión y publica el error sin lanzar', async () => {
    resetStore({ token: 'token-valido', user: NEIGHBOR, status: 'authenticated' });
    // HttpResponse.error() corta la conexión: el cliente traduce eso a NETWORK_ERROR.
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.error()));

    const user = await useAuthStore.getState().hydrate();

    expect(user).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      token: 'token-valido',
      user: NEIGHBOR,
      status: 'authenticated',
      isHydrating: false,
    });
    // El mensaje ya llega en español, listo para pintarlo en la interfaz.
    expect(useAuthStore.getState().error).toMatch(/conectar|servidor/i);
  });

  // Rama defensiva: token sin usuario (estado corrupto) + red caída -> status idle.
  it('con token pero sin usuario, un fallo de red deja status idle', async () => {
    resetStore({ token: 'token-valido' });
    // Mismo corte de red, pero partiendo de un estado incompleto.
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.error()));

    const user = await useAuthStore.getState().hydrate();

    expect(user).toBeNull();
    // Sin usuario que conservar, el status vuelve a idle y el error queda publicado.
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
  // isAuthenticated depende solo del token: el usuario puede llegar después de hidratar.
  it('isAuthenticated refleja la presencia de token', () => {
    // Con la tienda vacía no hay sesión, aunque no se haya llamado a hydrate.
    expect(useAuthStore.getState().isAuthenticated()).toBe(false);

    // Con token, aunque el usuario todavía no haya llegado de la API.
    resetStore({ token: 'token-valido', user: NEIGHBOR });

    expect(useAuthStore.getState().isAuthenticated()).toBe(true);
  });

  // hasRole admite un rol suelto o la lista blanca que usan las guardas de rol.
  it('hasRole compara el rol del usuario, individual o en lista', () => {
    resetStore({ token: 't', user: NEIGHBOR });

    expect(useAuthStore.getState().hasRole('NEIGHBOR')).toBe(true);
    expect(useAuthStore.getState().hasRole('PRESIDENT')).toBe(false);
    // La lista es exactamente la que pasan las guardas de rol en AllowedRoles.
    expect(useAuthStore.getState().hasRole(['NEIGHBOR', 'PRESIDENT'])).toBe(true);

    // Se cambia el rol para ejercitar la otra rama de la comprobación.
    resetStore({ token: 't', user: PRESIDENT });

    expect(useAuthStore.getState().hasRole('PRESIDENT')).toBe(true);
    expect(useAuthStore.getState().hasRole(['NEIGHBOR'])).toBe(false);
  });

  // Sin usuario ningún rol debe devolver true (evita accesos por defecto).
  it('hasRole es false sin usuario autenticado', () => {
    expect(useAuthStore.getState().hasRole('NEIGHBOR')).toBe(false);
    // Incluso con la lista completa: sin usuario no hay acceso por rol.
    expect(useAuthStore.getState().hasRole(['NEIGHBOR', 'PRESIDENT'])).toBe(false);
  });
});
