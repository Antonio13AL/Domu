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
  // Listado con paginación y orden: los parámetros viajan intactos.
  it('getUsers reenvía los query params', async () => {
    server.use(
      http.get('*/api/v1/users', ({ request: req }) => {
        // Se parsea la URL real dentro del handler: comprueba orden y codificación, no un objeto paralelo.
        expect(new URL(req.url).searchParams.toString()).toBe('page=2&limit=10&search=ana');
        return envelope({ users: [], page: 2, limit: 10, total: 0, total_pages: 0 });
      })
    );
    // La conversión objeto → query string la hace el cliente, no el módulo de dominio.
    const data = await getUsers({ page: 2, limit: 10, search: 'ana' });
    expect(data.users).toEqual([]);
    expect(data.total_pages).toBe(0);
  });

  // Lectura, edición y alta sobre la ruta /users/:id.
  it('getUser, createUser y updateUser apuntan al recurso correcto', async () => {
    // Tres endpoints distintos en el mismo test: cada operación debe apuntar a su ruta.
    server.use(
      http.get('*/api/v1/users/7', () => envelope({ user: { id_user: 7 } })),
      http.post('*/api/v1/users', () => envelope({ user: { id_user: 8 } }, 201)),
      http.patch('*/api/v1/users/7', () => envelope({ user: { id_user: 7, name: 'Ana' } }))
    );
    // Detalle: GET sobre /users/7.
    await expect(getUser(7)).resolves.toEqual({ user: { id_user: 7 } });
    // Alta: POST a la colección, responde 201 con el recurso creado.
    await expect(createUser({ name: 'Ana' })).resolves.toEqual({ user: { id_user: 8 } });
    // Edición parcial con PATCH sobre el mismo id, no reemplazo completo.
    await expect(updateUser(7, { name: 'Ana' })).resolves.toEqual({
      user: { id_user: 7, name: 'Ana' },
    });
  });

  // Activar o desactivar usuarios usa el booleano is_active en el cuerpo.
  it('updateStatus envía { is_active } a /users/:id/status', async () => {
    server.use(
      http.patch('*/api/v1/users/7/status', async ({ request: req }) => {
        // El booleano del llamante viaja como el campo is_active que espera el backend.
        expect(await req.json()).toEqual({ is_active: false });
        return envelope({ user: { id_user: 7, is_active: false } });
      })
    );
    // Segundo argumento booleano del módulo traducido al cuerpo del contrato.
    await expect(updateStatus(7, false)).resolves.toEqual({ user: { id_user: 7, is_active: false } });
  });
});
