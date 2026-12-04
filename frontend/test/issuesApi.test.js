import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext, isApiError } from '../src/api/client.js';
import {
  changeIssueStatus,
  createIssue,
  deleteIssue,
  getIssue,
  getIssues,
  updateIssue,
} from '../src/api/issuesApi.js';

/**
 * Tests del módulo `issuesApi` (`/issues`): listado paginado con filtros,
 * detalle, alta, edición, cambio de estado y borrado de incidencias.
 */

/** Cancela el contexto de auth entre tests para aislar el estado global. */
beforeEach(() => {
  clearAuthContext();
});

describe('issuesApi', () => {
  // Filtros de estado y paginación viajan como query params del listado.
  it('getIssues reenvía query params y filtros a /issues/communities/:id', async () => {
    server.use(
      http.get('*/api/v1/issues/communities/3', ({ request: req }) => {
        // Se compara la query serializada, con el orden exacto de los parámetros.
        expect(new URL(req.url).searchParams.toString()).toBe(
          'page=2&limit=10&status=PENDING&sort=priority&order=asc',
        );
        return envelope({ issues: [], page: 2, limit: 10, total: 0, total_pages: 0 });
      }),
    );
    // El módulo solo traslada los filtros; su validación es responsabilidad del backend.
    const data = await getIssues(3, {
      page: 2,
      limit: 10,
      status: 'PENDING',
      sort: 'priority',
      order: 'asc',
    });
    expect(data.issues).toEqual([]);
    expect(data.total_pages).toBe(0);
  });

  // Alta con 201 y lectura del campo issue dentro de data.
  it('createIssue envía el cuerpo a POST /issues/communities/:id con 201', async () => {
    server.use(
      http.post('*/api/v1/issues/communities/3', async ({ request: req }) => {
        // Cuerpo de alta tal cual, sin campos inventados ni eliminados en cliente.
        expect(await req.json()).toEqual({
          title: 'Fuga en el rellano',
          description: 'Gotera junto al portal.',
          category: 'PLUMBING',
        });
        // 201 con la incidencia creada y su estado inicial PENDING.
        return envelope({ issue: { id_issue: 9, status: 'PENDING' } }, 201);
      }),
    );
    await expect(
      createIssue(3, {
        title: 'Fuga en el rellano',
        description: 'Gotera junto al portal.',
        category: 'PLUMBING',
      }),
    ).resolves.toEqual({ issue: { id_issue: 9, status: 'PENDING' } });
  });

  // Detalle, edición y cambio de estado sobre la misma ruta /issues/:id.
  it('getIssue, updateIssue y changeIssueStatus apuntan al recurso correcto', async () => {
    // Detalle, edición y transición sobre el mismo id: un handler por método.
    server.use(
      http.get('*/api/v1/issues/9', () => envelope({ issue: { id_issue: 9 } })),
      http.patch('*/api/v1/issues/9', async ({ request: req }) => {
        expect(await req.json()).toEqual({ priority: 'HIGH' });
        return envelope({ issue: { id_issue: 9, priority: 'HIGH' } });
      }),
      http.patch('*/api/v1/issues/9/status', async ({ request: req }) => {
        // La transición va en { status } dentro de /issues/:id/status.
        expect(await req.json()).toEqual({ status: 'IN_PROGRESS' });
        return envelope({ issue: { id_issue: 9, status: 'IN_PROGRESS' } });
      }),
    );
    await expect(getIssue(9)).resolves.toEqual({ issue: { id_issue: 9 } });
    await expect(updateIssue(9, { priority: 'HIGH' })).resolves.toEqual({
      issue: { id_issue: 9, priority: 'HIGH' },
    });
    await expect(changeIssueStatus(9, 'IN_PROGRESS')).resolves.toEqual({
      issue: { id_issue: 9, status: 'IN_PROGRESS' },
    });
  });

  // El borrado responde { deleted: true }, no un 204 vacío.
  it('deleteIssue llama a DELETE /issues/:id y devuelve { deleted }', async () => {
    server.use(
      // El borrado responde con cuerpo de confirmación, no con un 204 vacío.
      http.delete('*/api/v1/issues/9', () => envelope({ deleted: true })),
    );
    await expect(deleteIssue(9)).resolves.toEqual({ deleted: true });
  });

  // 409: transición de estado en conflicto, con el error normalizado por el cliente.
  it('propaga ApiError en transición en conflicto (409)', async () => {
    server.use(
      http.patch(
        '*/api/v1/issues/9/status',
        () =>
          // Se devuelve el contrato de error del backend con el status 409 real.
          HttpResponse.json(
            { status: 'error', error: { code: 'CONFLICT', message: 'Transición no permitida.' } },
            { status: 409 },
          ),
      ),
    );
    // toSatisfy exige a la vez que sea ApiError y que coincidan status y code.
    await expect(changeIssueStatus(9, 'RESOLVED')).rejects.toSatisfy(
      (error) => isApiError(error) && error.status === 409 && error.code === 'CONFLICT',
    );
  });
});
