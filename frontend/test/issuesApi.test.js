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
  it('getIssues reenvía query params y filtros a /issues/communities/:id', async () => {
    server.use(
      http.get('*/api/v1/issues/communities/3', ({ request: req }) => {
        expect(new URL(req.url).searchParams.toString()).toBe(
          'page=2&limit=10&status=PENDING&sort=priority&order=asc',
        );
        return envelope({ issues: [], page: 2, limit: 10, total: 0, total_pages: 0 });
      }),
    );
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

  it('createIssue envía el cuerpo a POST /issues/communities/:id con 201', async () => {
    server.use(
      http.post('*/api/v1/issues/communities/3', async ({ request: req }) => {
        expect(await req.json()).toEqual({
          title: 'Fuga en el rellano',
          description: 'Gotera junto al portal.',
          category: 'PLUMBING',
        });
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

  it('getIssue, updateIssue y changeIssueStatus apuntan al recurso correcto', async () => {
    server.use(
      http.get('*/api/v1/issues/9', () => envelope({ issue: { id_issue: 9 } })),
      http.patch('*/api/v1/issues/9', async ({ request: req }) => {
        expect(await req.json()).toEqual({ priority: 'HIGH' });
        return envelope({ issue: { id_issue: 9, priority: 'HIGH' } });
      }),
      http.patch('*/api/v1/issues/9/status', async ({ request: req }) => {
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

  it('deleteIssue llama a DELETE /issues/:id y devuelve { deleted }', async () => {
    server.use(
      http.delete('*/api/v1/issues/9', () => envelope({ deleted: true })),
    );
    await expect(deleteIssue(9)).resolves.toEqual({ deleted: true });
  });

  it('propaga ApiError en transición en conflicto (409)', async () => {
    server.use(
      http.patch(
        '*/api/v1/issues/9/status',
        () =>
          HttpResponse.json(
            { status: 'error', error: { code: 'CONFLICT', message: 'Transición no permitida.' } },
            { status: 409 },
          ),
      ),
    );
    await expect(changeIssueStatus(9, 'RESOLVED')).rejects.toSatisfy(
      (error) => isApiError(error) && error.status === 409 && error.code === 'CONFLICT',
    );
  });
});
