import { beforeEach, describe, expect, it } from 'vitest';
import { http } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext } from '../src/api/client.js';
import { createUser, getUser, getUsers, updateStatus, updateUser } from '../src/api/usersApi.js';

/**
 * Tests del módulo `usersApi` (`/users`): listado paginado, detalle, alta,
 * edición y cambio de estado, reservados a `PRESIDENT` en el backend.
 */

/** Cancela el contexto de auth entre tests para aislar el estado global. */
beforeEach(() => {
  clearAuthContext();
});

describe('usersApi', () => {
  it('getUsers reenvía los query params', async () => {
    server.use(
      http.get('*/api/v1/users', ({ request: req }) => {
        expect(new URL(req.url).searchParams.toString()).toBe('page=2&limit=10&search=ana');
        return envelope({ users: [], page: 2, limit: 10, total: 0, total_pages: 0 });
      })
    );
    const data = await getUsers({ page: 2, limit: 10, search: 'ana' });
    expect(data.users).toEqual([]);
    expect(data.total_pages).toBe(0);
  });

  it('getUser, createUser y updateUser apuntan al recurso correcto', async () => {
    server.use(
      http.get('*/api/v1/users/7', () => envelope({ user: { id_user: 7 } })),
      http.post('*/api/v1/users', () => envelope({ user: { id_user: 8 } }, 201)),
      http.patch('*/api/v1/users/7', () => envelope({ user: { id_user: 7, name: 'Ana' } }))
    );
    await expect(getUser(7)).resolves.toEqual({ user: { id_user: 7 } });
    await expect(createUser({ name: 'Ana' })).resolves.toEqual({ user: { id_user: 8 } });
    await expect(updateUser(7, { name: 'Ana' })).resolves.toEqual({
      user: { id_user: 7, name: 'Ana' },
    });
  });

  it('updateStatus envía { is_active } a /users/:id/status', async () => {
    server.use(
      http.patch('*/api/v1/users/7/status', async ({ request: req }) => {
        expect(await req.json()).toEqual({ is_active: false });
        return envelope({ user: { id_user: 7, is_active: false } });
      })
    );
    await expect(updateStatus(7, false)).resolves.toEqual({ user: { id_user: 7, is_active: false } });
  });
});
