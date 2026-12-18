import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

/**
 * Servidor MSW compartido por la suite unitaria.
 * Los tests declaran sus handlers con `server.use(...)`; aquí solo viven los
 * endpoints por defecto para que las peticiones no previstas fallen ruidoso.
 */
export const server = setupServer(
  http.get('*/api/v1/health', () =>
    HttpResponse.json({ status: 'success', data: { ok: true } })
  ),
  // Sesión persistida: la revalidación de arranque la
  // pide en cada recarga; por defecto devuelve un vecino de la
  // comunidad1 con su vivienda.
  http.get('*/api/v1/auth/me', () =>
    envelope({
      user: {
        id_user: 7,
        name: 'Ana',
        surname: 'Prueba',
        email: 'ana@prueba.es',
        phone: '600000000',
        role: 'NEIGHBOR',
        id_community: 1,
        housing: '3-B',
        is_active: true,
      },
      communities: [
        {
          id_community: 1,
          name: 'Comunidad de prueba',
          address: 'Calle Mayor1',
          city: 'Madrid',
          housing: '3-B',
        },
      ],
    })
  ),
  // Resumen del panel por defecto: sin KPIs para que cualquier
  // suite que monte el Dashboard no caiga en «petición no prevista»;
  // los tests que necesiten una forma concreta la sobrescriben con `server.use`.
  http.get('*/api/v1/dashboard/summary', () =>
    envelope({
      summary: {
        role: 'NEIGHBOR',
        generated_at: '2026-12-08 00:00:00',
        kpis: {},
      },
    })
  ),
  // Detalle de comunidad por defecto: el Dashboard lo pide al
  // montar para mostrar el nombre en la bienvenida.
  http.get('*/api/v1/communities/:id', () =>
    envelope({
      community: {
        id_community: 1,
        name: 'Comunidad de prueba',
        city: 'Madrid',
        is_active: true,
      },
    })
  ),
  // Listados que consume el panel de inicio (incidencias, juntas y
  // reservas). Por defecto, vacíos; los tests que necesiten datos
  // los sobrescriben con `server.use(...)`.
  http.get('*/api/v1/issues/communities/*', () =>
    envelope({ issues: [], page: 1, limit: 5, total: 0, total_pages: 0 })
  ),
  http.get('*/api/v1/meetings/communities/*', () =>
    envelope({ meetings: [], page: 1, limit: 10, total: 0, total_pages: 0 })
  ),
  http.get('*/api/v1/bookings/communities/*', () =>
    envelope({ bookings: [], page: 1, limit: 10, total: 0, total_pages: 0 })
  ),
  // Historial de una incidencia: lo consume el panel de detalle en
  // vivo. Por defecto, sin comunicaciones.
  http.get(
    ({ request }) => new URL(request.url).pathname.endsWith("/updates"),
    () => envelope({ updates: [] })
  ),
  // Listado de votaciones de una junta: lo consume `MeetingDetailView`
  // en cualquier test que monte el detalle. Por defecto, sin
  // votaciones; los que necesiten datos lo sobrescriben con
  // `server.use(...)` (los handlers propios tienen prioridad).
  http.get('*/api/v1/votes/meetings/*', () =>
    envelope({ votes: [], page: 1, limit: 100, total: 0, total_pages: 0 })
  ),
  // Resultados de una votación: lo consume `VoteDetailView` cuando la
  // votación está cerrada (o el rol es presidencia). Por defecto,
  // recuento a cero; los tests con datos lo sobrescriben con
  // `server.use(...)`.
  http.get('*/api/v1/votes/*/results', () =>
    envelope({
      results: { AGREE: 0, DISAGREE: 0, NULL: 0 },
      total_responses: 0,
    })
  ),
  // Disponibilidad de un espacio: la consume `AvailabilityGrid` en todo
  // test que monte la vista de reservas. Por defecto, día sin ocupadas.
  http.get('*/api/v1/bookings/availability/communities/*', ({ request }) => {
    const url = new URL(request.url);
    return envelope({
      availability: {
        space_name: url.searchParams.get('space_name') ?? '',
        booking_date: url.searchParams.get('booking_date') ?? '',
        occupied: [],
      },
    });
  })
);

/**
 * Helper compartido: responde con el sobre estándar `{ status, data }` de la API.
 *
 * @param {unknown} data - Contenido del bloque `data`.
 * @param {number} [status=200] - Código HTTP de la respuesta.
 * @returns {Response} Respuesta JSON lista para el handler de MSW.
 */
export const envelope = (data, status = 200) =>
  HttpResponse.json({ status: 'success', data }, { status });
