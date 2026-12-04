import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from './server.js';
import { useAuthStore } from '../src/stores/authStore.js';
import { useCommunityStore } from '../src/stores/communityStore.js';

/** Pruebas: persistencia selectiva, rehidratación y ciclo de sesión. */

const STORAGE_KEY = 'domu-auth';

const USER = {
  id_user: 7,
  name: 'Ana',
  surname: 'López',
  email: 'ana@example.com',
  phone: null,
  role: 'NEIGHBOR',
  id_community: 3,
  housing: '4-B',
};

/** Lee el contenido crudo guardado por el `persist` del authStore. */
function readPersisted() {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

beforeEach(() => {
  window.localStorage.clear();
  useAuthStore.setState({
    user: null,
    token: null,
    status: 'idle',
    error: null,
    isHydrating: false,
  });
  useCommunityStore.setState({
    community: null,
    membership: null,
    status: 'idle',
    error: null,
  });
});

describe('persistencia selectiva', () => {
  // Regla de partialize: solo token y user; status, error e isHydrating son transitorios.
  it('escribe solo token y user, nunca los campos transitorios', () => {
    useAuthStore.setState({
      token: 'token-123',
      user: USER,
      // Se fija a propósito un estado transitorio para comprobar que NO se persiste.
      status: 'error',
      error: 'No se pudo iniciar sesión.',
      isHydrating: true,
    });

    // readPersisted() deserializa lo que el middleware persist dejó en localStorage.
    const persisted = readPersisted();

    expect(persisted.state).toEqual({ token: 'token-123', user: USER });
    expect(persisted.state).not.toHaveProperty('status');
    expect(persisted.state).not.toHaveProperty('error');
    expect(persisted.state).not.toHaveProperty('isHydrating');
  });

  // Simula la recarga del navegador: persist.rehydrate() relee localStorage por su cuenta.
  it('rehidrata token y user desde localStorage sin traer estados transitorios', async () => {
    // Orden importante: primero el estado (el `persist` escribe) y después la
    // semilla, para que el guardado no pise lo que vamos a rehidratar.
    useAuthStore.setState({
      user: null,
      token: null,
      status: 'idle',
      error: null,
      isHydrating: false,
    });
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { token: 'persistido', user: USER }, version: 0 }),
    );

    // rehydrate() ejecuta el mismo ciclo de carga que al abrir la pestaña.
    await useAuthStore.persist.rehydrate();

    // Solo se recuperan token y user; el resto de campos arranca limpio.
    expect(useAuthStore.getState()).toMatchObject({
      token: 'persistido',
      user: USER,
      status: 'idle',
      error: null,
      isHydrating: false,
    });
  });

  // El logout debe vaciar también el almacén para no dejar restos de la sesión anterior.
  it('logout limpia el store y refleja la sesión vacía en localStorage', () => {
    useAuthStore.setState({ token: 't', user: USER, status: 'authenticated' });

    // Una sola acción: cambia la memoria y, gracias al persist, también el disco.
    useAuthStore.getState().logout();

    expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, status: 'idle' });
    // El almacén no debe conservar restos de la sesión recién cerrada.
    expect(readPersisted().state).toEqual({ token: null, user: null });
  });
});

describe('ciclo de sesión', () => {
  // setSession es la vía corta que usa el flujo de invitación, sin llamar a la API.
  it('setSession fija la sesión sin llamar a la API', () => {
    // Sin llamada a la API: escribe directamente el par token/usuario.
    useAuthStore.getState().setSession({ token: 'directo', user: USER });

    expect(useAuthStore.getState()).toMatchObject({
      token: 'directo',
      user: USER,
      status: 'authenticated',
      error: null,
    });
  });

  // El login fija además el contexto de membresía que consume communityStore.
  it('login exitoso guarda la sesión y fija la membresía de comunidad', async () => {
    server.use(
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json({ status: 'success', data: { token: 'nuevo', user: USER } }, { status: 201 })
      )
    );

    // El login devuelve exactamente la misma sesión que guarda en el store.
    const session = await useAuthStore
      .getState()
      .login({ email: 'ana@example.com', password: 'secreta123' });

    expect(session).toEqual({ token: 'nuevo', user: USER });
    expect(useAuthStore.getState()).toMatchObject({
      token: 'nuevo',
      user: USER,
      status: 'authenticated',
      error: null,
    });
    expect(readPersisted().state).toEqual({ token: 'nuevo', user: USER });
    // Efecto colateral verificado: el communityStore recibe su contexto en el mismo paso.
    expect(useCommunityStore.getState().membership).toEqual({
      id_community: 3,
      housing: '4-B',
      role: 'NEIGHBOR',
    });
  });

  // 401: mensaje visible para el formulario y ningún token persistido en localStorage.
  it('login fallido deja status error, sin token y propaga el ApiError', async () => {
    server.use(
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json(
          {
            status: 'error',
            error: { code: 'UNAUTHORIZED', message: 'Credenciales incorrectas.', details: null },
          },
          { status: 401 }
        )
      )
    );

    // Se captura el ApiError para comprobar que el store lo vuelve a lanzar.
    const error = await useAuthStore
      .getState()
      .login({ email: 'ana@example.com', password: 'mala' })
      .catch((err) => err);

    expect(error).toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
    expect(useAuthStore.getState()).toMatchObject({
      token: null,
      user: null,
      status: 'error',
      error: 'Credenciales incorrectas.',
    });
    expect(readPersisted().state).toEqual({ token: null, user: null });
  });
});
