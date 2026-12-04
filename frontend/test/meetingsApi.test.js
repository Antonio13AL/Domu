import { beforeEach, describe, expect, it } from 'vitest';
import { http } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext } from '../src/api/client.js';
import {
  changeMeetingStatus,
  confirmAttendance,
  createMeeting,
  getAttendance,
  getMeeting,
  getMeetings,
  updateMeeting,
} from '../src/api/meetingsApi.js';

/**
 * Tests del módulo `meetingsApi` (`/meetings`): listado paginado con filtro
 * de estado, detalle, alta, edición, cambio de estado y asistencia.
 */

/** Cancela el contexto de auth entre tests para aislar el estado global. */
beforeEach(() => {
  clearAuthContext();
});

describe('meetingsApi', () => {
  // El filtro de estado viaja como query param en el listado.
  it('getMeetings reenvía query params y filtro state', async () => {
    server.use(
      http.get('*/api/v1/meetings/communities/3', ({ request: req }) => {
        // El handler compara la query ya serializada: valida orden y codificación reales.
        expect(new URL(req.url).searchParams.toString()).toBe(
          'page=1&limit=20&state=SCHEDULED&sort=date&order=asc',
        );
        return envelope({ meetings: [], page: 1, limit: 20, total: 0, total_pages: 0 });
      }),
    );
    // El primer argumento (id de comunidad) se convierte en la ruta /communities/3.
    const data = await getMeetings(3, {
      page: 1,
      limit: 20,
      state: 'SCHEDULED',
      sort: 'date',
      order: 'asc',
    });
    expect(data.meetings).toEqual([]);
  });

  // Alta con 201 y lectura del campo meeting dentro de data.
  it('createMeeting envía el cuerpo a POST /meetings/communities/:id con 201', async () => {
    server.use(
      http.post('*/api/v1/meetings/communities/3', async ({ request: req }) => {
        // El cuerpo debe llegar idéntico, sin claves añadidas ni renombradas por el cliente.
        expect(await req.json()).toEqual({
          date: '2026-12-10',
          start_time: '18:00',
          end_time: '19:30',
          title: 'Junta mensual',
        });
        // Respuesta 201 con el recurso recién creado dentro de data.
        return envelope({ meeting: { id_meeting: 5, state: 'SCHEDULED' } }, 201);
      }),
    );
    await expect(
      createMeeting(3, {
        date: '2026-12-10',
        start_time: '18:00',
        end_time: '19:30',
        title: 'Junta mensual',
      }),
    ).resolves.toEqual({ meeting: { id_meeting: 5, state: 'SCHEDULED' } });
  });

  // Detalle, edición y cambio de estado sobre /meetings/:id.
  it('getMeeting, updateMeeting y changeMeetingStatus apuntan al recurso correcto', async () => {
    // Tres handlers sobre la misma colección: cada operación recibe su ruta exacta.
    server.use(
      http.get('*/api/v1/meetings/5', () => envelope({ meeting: { id_meeting: 5 } })),
      http.patch('*/api/v1/meetings/5', async ({ request: req }) => {
        expect(await req.json()).toEqual({ minutes: 'Acta aprobada.' });
        return envelope({ meeting: { id_meeting: 5, minutes: 'Acta aprobada.' } });
      }),
      http.patch('*/api/v1/meetings/5/status', async ({ request: req }) => {
        // La transición viaja envuelta en { state }, no como string suelto.
        expect(await req.json()).toEqual({ state: 'CLOSED' });
        return envelope({ meeting: { id_meeting: 5, state: 'CLOSED' } });
      }),
    );
    await expect(getMeeting(5)).resolves.toEqual({ meeting: { id_meeting: 5 } });
    await expect(updateMeeting(5, { minutes: 'Acta aprobada.' })).resolves.toEqual({
      meeting: { id_meeting: 5, minutes: 'Acta aprobada.' },
    });
    // El string que pasa el llamante se traduce en el cuerpo { state }.
    await expect(changeMeetingStatus(5, 'CLOSED')).resolves.toEqual({
      meeting: { id_meeting: 5, state: 'CLOSED' },
    });
  });

  // Asistencia: lectura de attendees y envío de attendance_status por PUT.
  it('getAttendance devuelve attendees y confirmAttendance envía attendance_status por PUT', async () => {
    server.use(
      http.get('*/api/v1/meetings/5/attendance', () =>
        envelope({ attendees: [{ id_user: 7, attendance_status: 'PENDING' }] }),
      ),
      // La confirmación usa PUT (reemplazo del estado de asistencia), no POST.
      http.put('*/api/v1/meetings/5/attendance', async ({ request: req }) => {
        expect(await req.json()).toEqual({ attendance_status: 'ATTENDED' });
        return envelope({ attendance: { id_user: 7, attendance_status: 'ATTENDED' } });
      }),
    );
    await expect(getAttendance(5)).resolves.toEqual({
      attendees: [{ id_user: 7, attendance_status: 'PENDING' }],
    });
    // La respuesta devuelve { attendance } ya con el estado actualizado.
    await expect(confirmAttendance(5, 'ATTENDED')).resolves.toEqual({
      attendance: { id_user: 7, attendance_status: 'ATTENDED' },
    });
  });
});
