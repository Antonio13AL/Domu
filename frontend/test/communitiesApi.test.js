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
  // Paginación y orden del listado viajan como query params.
  it('getCommunities pagina el listado', async () => {
    // GET y PATCH comparten la misma ruta: el método HTTP distingue la operación.
    server.use(
      http.get('*/api/v1/communities', () =>
        envelope({ communities: [{ id_community: 1 }], page: 1, limit: 20, total: 1, total_pages: 1 })
      )
    );
    // Página 1 con un solo registro en el falso backend: se comprueba la lectura del listado.
    const data = await getCommunities({ page: 1 });
    expect(data.communities).toHaveLength(1);
    expect(data.total).toBe(1);
  });

  // Lectura y escritura comparten la ruta /communities/:id.
  it('getCommunity y updateCommunity usan /communities/:id', async () => {
    server.use(
      http.get('*/api/v1/communities/3', () => envelope({ community: { id_community: 3 } })),
      http.patch('*/api/v1/communities/3', () => envelope({ community: { id_community: 3, name: 'N' } }))
    );
    await expect(getCommunity(3)).resolves.toEqual({ community: { id_community: 3 } });
    // Edición parcial: solo viaja la clave modificada, no el objeto completo.
    await expect(updateCommunity(3, { name: 'N' })).resolves.toEqual({
      community: { id_community: 3, name: 'N' },
    });
  });

  // Alta restringida a PRESIDENT en backend; aquí solo se verifica la llamada.
  it('createCommunity devuelve 201 con la comunidad creada', async () => {
    // Alta con 201; la restricción de rol la aplica el backend y aquí solo se prueba la llamada.
    server.use(http.post('*/api/v1/communities', () => envelope({ community: { id_community: 9 } }, 201)));
    await expect(
      createCommunity({ name: 'N', address: 'C', city: 'M', postal_code: '28001' })
    ).resolves.toEqual({ community: { id_community: 9 } });
  });

  // Archivar o reactivar usa el booleano en el campo is_active del cuerpo.
  it('updateStatus archiva con { is_active: false }', async () => {
    server.use(
      http.patch('*/api/v1/communities/3/status', async ({ request: req }) => {
        // El booleano del llamante viaja como el campo is_active, sin envoltorios.
        expect(await req.json()).toEqual({ is_active: false });
        return envelope({ community: { id_community: 3, is_active: false } });
      })
    );
    await expect(updateStatus(3, false)).resolves.toEqual({
      community: { id_community: 3, is_active: false },
    });
  });

  // POST sin cuerpo: el cliente no debe añadir Content-Type ni payload alguno.
  it('rotateInviteCode hace POST sin cuerpo', async () => {
    server.use(
      http.post('*/api/v1/communities/3/invite-code', async ({ request: req }) => {
        // Sin cuerpo no debe emitirse Content-Type: evita un POST vacío mal formado.
        expect(req.headers.get('content-type')).toBeNull();
        return envelope({ community: { id_community: 3, invite_code: 'NEW' } });
      })
    );
    // La respuesta trae el código nuevo; el anterior queda invalidado en backend.
    await expect(rotateInviteCode(3)).resolves.toEqual({
      community: { id_community: 3, invite_code: 'NEW' },
    });
  });

  // Miembros paginados con los mismos parámetros que el resto de listados.
  it('getMembers lista /members con sus params', async () => {
    server.use(
      http.get('*/api/v1/communities/3/members', ({ request: req }) => {
        // Se lee un parámetro suelto: comprueba que no se pierde al serializar.
        expect(new URL(req.url).searchParams.get('sort')).toBe('name');
        return envelope({ members: [], page: 1, limit: 20, total: 0, total_pages: 0 });
      })
    );
    const data = await getMembers(3, { sort: 'name' });
    expect(data.members).toEqual([]);
  });

  // Alta, edición de vivienda y baja: tres métodos sobre /members/:userId.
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
    // La vivienda viaja como tercer argumento y el cliente la envuelve en { housing }.
    await expect(updateMember(3, 5, 'C')).resolves.toEqual({ member: { id_user: 5, housing: 'C' } });
    // La baja responde con el miembro desvinculado, no con un 204 vacío.
    await expect(removeMember(3, 5)).resolves.toEqual({ member: { id_user: 5 } });
  });
});
