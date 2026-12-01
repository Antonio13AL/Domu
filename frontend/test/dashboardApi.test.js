import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext, isApiError } from '../src/api/client.js';
import { getSummary } from '../src/api/dashboardApi.js';

/**
 * Tests del módulo `dashboardApi` (`/dashboard`): resumen de KPIs por
 * rol sin parámetros de ruta y propagación de `ApiError`.
 */

/** Cancela el contexto de auth entre tests para aislar el estado global. */
beforeEach(() => {
  clearAuthContext();
});

describe('dashboardApi', () => {
  it('getSummary llama a GET /dashboard/summary sin query params', async () => {
    server.use(
      http.get('*/api/v1/dashboard/summary', ({ request: req }) => {
        expect(new URL(req.url).search).toBe('');
        return envelope({
          summary: {
            role: 'NEIGHBOR',
            generated_at: '2026-12-01 09:00:00',
            kpis: {
              open_issues: 3,
              pending_votes: 1,
              next_meeting: null,
              next_booking: null,
            },
          },
        });
      }),
    );
    const data = await getSummary();
    expect(data.summary.role).toBe('NEIGHBOR');
    expect(data.summary.kpis.open_issues).toBe(3);
  });

  it('devuelve el bloque de KPIs del presidente con sus métricas', async () => {
    server.use(
      http.get('*/api/v1/dashboard/summary', () =>
        envelope({
          summary: {
            role: 'PRESIDENT',
            generated_at: '2026-12-01 09:00:00',
            kpis: {
              open_issues: 5,
              pending_bookings: 2,
              issues_by_status: { PENDING: 2, IN_PROGRESS: 3, RESOLVED: 4, REJECTED: 1 },
              bookings_by_status: { PENDING: 2, CONFIRMED: 6, CANCELLED: 1, REJECTED: 0 },
              active_members: { total: 30, by_role: { NEIGHBOR: 28, PRESIDENT: 2 } },
              upcoming_meetings: [],
              open_votes: [],
            },
          },
        }),
      ),
    );
    const { summary } = await getSummary();
    expect(summary.role).toBe('PRESIDENT');
    expect(summary.kpis.active_members).toEqual({
      total: 30,
      by_role: { NEIGHBOR: 28, PRESIDENT: 2 },
    });
    expect(summary.kpis.issues_by_status.PENDING).toBe(2);
  });

  it('propaga ApiError 403 cuando no hay comunidad activa', async () => {
    server.use(
      http.get(
        '*/api/v1/dashboard/summary',
        () =>
          HttpResponse.json(
            {
              status: 'error',
              error: { code: 'FORBIDDEN', message: 'No pertenece a ninguna comunidad activa.' },
            },
            { status: 403 },
          ),
      ),
    );
    await expect(getSummary()).rejects.toSatisfy(
      (error) => isApiError(error) && error.status === 403 && error.code === 'FORBIDDEN',
    );
  });
});
