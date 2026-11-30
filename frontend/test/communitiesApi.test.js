import { beforeEach, describe, expect, it } from 'vitest';
import { http } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext } from '../src/api/client.js';
import {
  addMember,
  createCommunity,
  getCommunities,
  getCommunity,
  getMembers,
  removeMember,
  rotateInviteCode,
  updateCommunity,
  updateMember,
  updateStatus,
} from '../src/api/communitiesApi.js';

/**
 * Tests del módulo `communitiesApi` (`/communities`): listado y detalle de la
 * comunidad, alta/edición/archivado, rotación del código de invitación y
 * gestión de miembros.
 */

/** Cancela el contexto de auth entre tests para aislar el estado global. */
beforeEach(() => {
  clearAuthContext();
});

describe('communitiesApi', () => {
  it('getCommunities pagina el listado', async () => {
    server.use(
      http.get('*/api/v1/communities', () =>
        envelope({ communities: [{ id_community: 1 }], page: 1, limit: 20, total: 1, total_pages: 1 })
      )
    );
    const data = await getCommunities({ page: 1 });
    expect(data.communities).toHaveLength(1);
    expect(data.total).toBe(1);
  });

  it('getCommunity y updateCommunity usan /communities/:id', async () => {
    server.use(
      http.get('*/api/v1/communities/3', () => envelope({ community: { id_community: 3 } })),
      http.patch('*/api/v1/communities/3', () => envelope({ community: { id_community: 3, name: 'N' } }))
    );
    await expect(getCommunity(3)).resolves.toEqual({ community: { id_community: 3 } });
    await expect(updateCommunity(3, { name: 'N' })).resolves.toEqual({
      community: { id_community: 3, name: 'N' },
    });
  });

  it('createCommunity devuelve 201 con la comunidad creada', async () => {
    server.use(http.post('*/api/v1/communities', () => envelope({ community: { id_community: 9 } }, 201)));
    await expect(
      createCommunity({ name: 'N', address: 'C', city: 'M', postal_code: '28001' })
    ).resolves.toEqual({ community: { id_community: 9 } });
  });

  it('updateStatus archiva con { is_active: false }', async () => {
    server.use(
      http.patch('*/api/v1/communities/3/status', async ({ request: req }) => {
        expect(await req.json()).toEqual({ is_active: false });
        return envelope({ community: { id_community: 3, is_active: false } });
      })
    );
    await expect(updateStatus(3, false)).resolves.toEqual({
      community: { id_community: 3, is_active: false },
    });
  });

  it('rotateInviteCode hace POST sin cuerpo', async () => {
    server.use(
      http.post('*/api/v1/communities/3/invite-code', async ({ request: req }) => {
        expect(req.headers.get('content-type')).toBeNull();
        return envelope({ community: { id_community: 3, invite_code: 'NEW' } });
      })
    );
    await expect(rotateInviteCode(3)).resolves.toEqual({
      community: { id_community: 3, invite_code: 'NEW' },
    });
  });

  it('getMembers lista /members con sus params', async () => {
    server.use(
      http.get('*/api/v1/communities/3/members', ({ request: req }) => {
        expect(new URL(req.url).searchParams.get('sort')).toBe('name');
        return envelope({ members: [], page: 1, limit: 20, total: 0, total_pages: 0 });
      })
    );
    const data = await getMembers(3, { sort: 'name' });
    expect(data.members).toEqual([]);
  });

  it('addMember, updateMember y removeMember cubren los miembros', async () => {
    server.use(
      http.post('*/api/v1/communities/3/members', async ({ request: req }) => {
        expect(await req.json()).toEqual({ id_user: 5, housing: 'B' });
        return envelope({ member: { id_user: 5 } }, 201);
      }),
      http.patch('*/api/v1/communities/3/members/5', async ({ request: req }) => {
        expect(await req.json()).toEqual({ housing: 'C' });
        return envelope({ member: { id_user: 5, housing: 'C' } });
      }),
      http.delete('*/api/v1/communities/3/members/5', () => envelope({ member: { id_user: 5 } }))
    );
    await expect(addMember(3, { id_user: 5, housing: 'B' })).resolves.toEqual({
      member: { id_user: 5 },
    });
    await expect(updateMember(3, 5, 'C')).resolves.toEqual({ member: { id_user: 5, housing: 'C' } });
    await expect(removeMember(3, 5)).resolves.toEqual({ member: { id_user: 5 } });
  });
});
