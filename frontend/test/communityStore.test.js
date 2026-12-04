import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from './server.js';
import {
  selectCommunity,
  selectCommunityStatus,
  selectMembership,
  useCommunityStore,
} from '../src/stores/communityStore.js';
import { useAuthStore } from '../src/stores/authStore.js';

/** Pruebas: comunidad activa, membresía/rol y reset de sesión. */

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

const COMMUNITY_DETAIL = {
  id_community: 3,
  name: 'Residencial Olmos',
  address: 'Mayor 1',
  city: 'Madrid',
  postal_code: '28001',
  is_active: true,
};

function resetStores(overrides = {}) {
  useAuthStore.setState({
    user: null,
    token: null,
    status: 'idle',
    error: null,
    isHydrating: false,
    ...overrides,
  });
  useCommunityStore.setState({
    community: null,
    membership: null,
    status: 'idle',
    error: null,
  });
}

beforeEach(() => {
  resetStores();
});

describe('communityStore membresía', () => {
  // Estado inicial limpio: nada de datos de sesiones anteriores.
  it('arranca sin comunidad ni membresía', () => {
    // Se exige el contrato completo del estado inicial, no solo un campo suelto.
    expect(useCommunityStore.getState()).toMatchObject({
      community: null,
      membership: null,
      status: 'idle',
      error: null,
    });
  });

  // La membresía llega de la sesión, no de una llamada a la red.
  it('setMembership fija el contexto de membresía/rol sin llamar a la API', () => {
    useCommunityStore
      .getState()
      // Llamada síncrona: no hay promesa ni efecto de red detrás.
      .setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });

    // Se compara el objeto completo, incluido el rol añadido en hydrate.
    expect(useCommunityStore.getState().membership).toEqual({
      id_community: 3,
      housing: '4-B',
      role: 'NEIGHBOR',
    });
    // status describe la carga del DETALLE, así que sigue en idle tras fijar la membresía.
    expect(useCommunityStore.getState().status).toBe('idle');
  });

  // Un usuario sin comunidad debe quedar sin contexto, no con datos viejos.
  it('setMembership sin comunidad limpia el contexto', () => {
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    // Segunda llamada sin id de comunidad: debe vaciar lo anterior, no acumularlo.
    useCommunityStore.getState().setMembership({ id_community: null, housing: null, role: 'NEIGHBOR' });

    // Todo el estado vuelve a su valor inicial, sin restos de la membresía previa.
    expect(useCommunityStore.getState()).toMatchObject({
      membership: null,
      community: null,
      status: 'idle',
      error: null,
    });
  });

  // Los selectores permiten re-render selectivo en los componentes consumidores.
  it('los selectores devuelven el estado correspondiente', () => {
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });

    // Se captura el snapshot: los selectores son funciones puras sobre ese estado.
    const state = useCommunityStore.getState();
    expect(selectMembership(state)).toEqual({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    // Tres selectores distintos sobre el mismo snapshot, cada uno con su parcela.
    expect(selectCommunity(state)).toBeNull();
    expect(selectCommunityStatus(state)).toBe('idle');
  });

  // Si ya había detalle cargado, fijar la membresía no debe degradar el status.
  it('setMembership conserva status loaded si ya había detalle', async () => {
    server.use(
      http.get('*/api/v1/communities/3', () =>
        HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } })
      )
    );
    // Primero se carga el detalle para dejar el status en loaded.
    await useCommunityStore.getState().loadCommunity(3);

    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'PRESIDENT' });

    // El status no retrocede a idle por fijar la membresía.
    expect(selectCommunityStatus(useCommunityStore.getState())).toBe('loaded');
    expect(selectCommunity(useCommunityStore.getState())).toEqual(COMMUNITY_DETAIL);
  });
});

describe('communityStore.loadCommunity', () => {
  // status: loading se observa DURANTE la llamada, no solo al resolver.
  it('carga el detalle y pasa por loading', async () => {
    // Bandera leída dentro del handler: demuestra el estado DURANTE la petición.
    let loadingDuringCall = false;

    server.use(
      http.get('*/api/v1/communities/3', () => {
        loadingDuringCall = useCommunityStore.getState().status === 'loading';
        return HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } });
      })
    );

    // Devuelve la comunidad ya desenvelopada, lista para el store.
    const community = await useCommunityStore.getState().loadCommunity(3);

    expect(loadingDuringCall).toBe(true);
    expect(community).toEqual(COMMUNITY_DETAIL);
    expect(useCommunityStore.getState()).toMatchObject({
      community: COMMUNITY_DETAIL,
      status: 'loaded',
      error: null,
    });
  });

  // 404: el mensaje del backend se publica y el error se propaga a la vista.
  it('con error 404 deja status error, publica el mensaje y propaga', async () => {
    server.use(
      http.get('*/api/v1/communities/99', () =>
        HttpResponse.json(
          {
            status: 'error',
            error: { code: 'NOT_FOUND', message: 'La comunidad no existe.', details: null },
          },
          { status: 404 }
        )
      )
    );

    // Se captura el rechazo para poder inspeccionar code y status en la siguiente línea.
    const error = await useCommunityStore.getState().loadCommunity(99).catch((err) => err);

    expect(error).toMatchObject({ code: 'NOT_FOUND', status: 404 });
    // El store queda también en error: la vista no tiene que preguntarlo por su cuenta.
    expect(useCommunityStore.getState()).toMatchObject({
      status: 'error',
      error: 'La comunidad no existe.',
    });
  });

  // Sin identificador la carga no empieza y el estado no se contamina.
  it('sin identificador lanza TypeError sin tocar el estado', async () => {
    // Error de programación, no HTTP: el argumento se valida antes de tocar la red.
    await expect(useCommunityStore.getState().loadCommunity(null)).rejects.toBeInstanceOf(TypeError);
    expect(useCommunityStore.getState().status).toBe('idle');
  });

  // Reset es la base tanto del logout como de la purga por 401.
  it('Reset limpia comunidad, membresía y estado', async () => {
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    server.use(
      http.get('*/api/v1/communities/3', () =>
        HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } })
      )
    );
    await useCommunityStore.getState().loadCommunity(3);

    // Acción única que deshace lo hecho en los dos pasos anteriores.
    useCommunityStore.getState().reset();

    // Estado vacío idéntico al inicial del primer test del bloque.
    expect(useCommunityStore.getState()).toMatchObject({
      community: null,
      membership: null,
      status: 'idle',
      error: null,
    });
  });
});

describe('Integración con authStore', () => {
  // /auth/me devuelve communities[]: se toma la primera con el rol del usuario.
  it('hydrate fija la membresía a partir de /auth/me', async () => {
    resetStores({ token: 'token-valido' });

    server.use(
      http.get('*/api/v1/auth/me', () =>
        HttpResponse.json({
          status: 'success',
          data: {
            user: USER,
            communities: [
              { id_community: 3, name: 'Residencial Olmos', address: 'Mayor 1', city: 'Madrid', housing: '4-B' },
            ],
          },
        })
      )
    );

    // La única llamada es la de authStore: el communityStore solo recibe el resultado.
    await useAuthStore.getState().hydrate();

    expect(useCommunityStore.getState().membership).toEqual({
      id_community: 3,
      name: 'Residencial Olmos',
      address: 'Mayor 1',
      city: 'Madrid',
      housing: '4-B',
      role: 'NEIGHBOR',
    });
  });

  // El logout no puede dejar visible la comunidad de la sesión anterior.
  it('Logout limpia la comunidad activa', async () => {
    resetStores({ token: 't', user: USER, status: 'authenticated' });
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    server.use(
      http.get('*/api/v1/communities/3', () =>
        HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } })
      )
    );
    // Se deja el detalle cargado para que el reset tenga algo que limpiar.
    await useCommunityStore.getState().loadCommunity(3);

    // Un único logout debe arrastrar también el communityStore.
    useAuthStore.getState().logout();

    expect(useCommunityStore.getState()).toMatchObject({
      community: null,
      membership: null,
      status: 'idle',
      error: null,
    });
  });

  // La purga por 401 durante la hidratación debe alcanzar también la comunidad.
  it('Un 401 durante la hidratación también purga la comunidad', async () => {
    resetStores({ token: 'caducado', user: USER, status: 'authenticated' });
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });

    server.use(
      http.get('*/api/v1/auth/me', () =>
        HttpResponse.json(
          { status: 'error', error: { code: 'UNAUTHORIZED', message: 'Token inválido.', details: null } },
          { status: 401 }
        )
      )
    );

    // El 401 lo gestiona hydrate dentro del store, no la vista.
    await useAuthStore.getState().hydrate();

    // La purga por sesión inválida alcanza el contexto de comunidad.
    expect(useCommunityStore.getState().membership).toBeNull();
    expect(useCommunityStore.getState().community).toBeNull();
  });
});
