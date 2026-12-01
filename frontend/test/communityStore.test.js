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
  it('arranca sin comunidad ni membresía', () => {
    expect(useCommunityStore.getState()).toMatchObject({
      community: null,
      membership: null,
      status: 'idle',
      error: null,
    });
  });

  it('setMembership fija el contexto de membresía/rol sin llamar a la API', () => {
    useCommunityStore
      .getState()
      .setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });

    expect(useCommunityStore.getState().membership).toEqual({
      id_community: 3,
      housing: '4-B',
      role: 'NEIGHBOR',
    });
    expect(useCommunityStore.getState().status).toBe('idle');
  });

  it('setMembership sin comunidad limpia el contexto', () => {
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    useCommunityStore.getState().setMembership({ id_community: null, housing: null, role: 'NEIGHBOR' });

    expect(useCommunityStore.getState()).toMatchObject({
      membership: null,
      community: null,
      status: 'idle',
      error: null,
    });
  });

  it('los selectores devuelven el estado correspondiente', () => {
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });

    const state = useCommunityStore.getState();
    expect(selectMembership(state)).toEqual({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    expect(selectCommunity(state)).toBeNull();
    expect(selectCommunityStatus(state)).toBe('idle');
  });

  it('setMembership conserva status loaded si ya había detalle', async () => {
    server.use(
      http.get('*/api/v1/communities/3', () =>
        HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } })
      )
    );
    await useCommunityStore.getState().loadCommunity(3);

    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'PRESIDENT' });

    expect(selectCommunityStatus(useCommunityStore.getState())).toBe('loaded');
    expect(selectCommunity(useCommunityStore.getState())).toEqual(COMMUNITY_DETAIL);
  });
});

describe('communityStore.loadCommunity', () => {
  it('carga el detalle y pasa por loading', async () => {
    let loadingDuringCall = false;

    server.use(
      http.get('*/api/v1/communities/3', () => {
        loadingDuringCall = useCommunityStore.getState().status === 'loading';
        return HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } });
      })
    );

    const community = await useCommunityStore.getState().loadCommunity(3);

    expect(loadingDuringCall).toBe(true);
    expect(community).toEqual(COMMUNITY_DETAIL);
    expect(useCommunityStore.getState()).toMatchObject({
      community: COMMUNITY_DETAIL,
      status: 'loaded',
      error: null,
    });
  });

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

    const error = await useCommunityStore.getState().loadCommunity(99).catch((err) => err);

    expect(error).toMatchObject({ code: 'NOT_FOUND', status: 404 });
    expect(useCommunityStore.getState()).toMatchObject({
      status: 'error',
      error: 'La comunidad no existe.',
    });
  });

  it('sin identificador lanza TypeError sin tocar el estado', async () => {
    await expect(useCommunityStore.getState().loadCommunity(null)).rejects.toBeInstanceOf(TypeError);
    expect(useCommunityStore.getState().status).toBe('idle');
  });

  it('reset limpia comunidad, membresía y estado', async () => {
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    server.use(
      http.get('*/api/v1/communities/3', () =>
        HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } })
      )
    );
    await useCommunityStore.getState().loadCommunity(3);

    useCommunityStore.getState().reset();

    expect(useCommunityStore.getState()).toMatchObject({
      community: null,
      membership: null,
      status: 'idle',
      error: null,
    });
  });
});

describe('integración con authStore', () => {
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

  it('logout limpia la comunidad activa', async () => {
    resetStores({ token: 't', user: USER, status: 'authenticated' });
    useCommunityStore.getState().setMembership({ id_community: 3, housing: '4-B', role: 'NEIGHBOR' });
    server.use(
      http.get('*/api/v1/communities/3', () =>
        HttpResponse.json({ status: 'success', data: { community: COMMUNITY_DETAIL } })
      )
    );
    await useCommunityStore.getState().loadCommunity(3);

    useAuthStore.getState().logout();

    expect(useCommunityStore.getState()).toMatchObject({
      community: null,
      membership: null,
      status: 'idle',
      error: null,
    });
  });

  it('un 401 durante la hidratación también purga la comunidad', async () => {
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

    await useAuthStore.getState().hydrate();

    expect(useCommunityStore.getState().membership).toBeNull();
    expect(useCommunityStore.getState().community).toBeNull();
  });
});
