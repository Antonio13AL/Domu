import { beforeEach, describe, expect, it } from 'vitest';
import { http } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext } from '../src/api/client.js';
import {
  cancelBooking,
  changeBookingStatus,
  createBooking,
  getAvailability,
  getBooking,
  getBookings,
  updateBooking,
} from '../src/api/bookingsApi.js';

/**
 * Tests del módulo `bookingsApi` (`/bookings`): listado paginado con
 * filtros, disponibilidad, alta, edición, resolución de estado y
 * cancelación (que no borra la fila).
 */

/** Cancela el contexto de auth entre tests para aislar el estado global. */
beforeEach(() => {
  clearAuthContext();
});

describe('bookingsApi', () => {
  // Los filtros del listado deben viajar intactos del hook a la query string.
  it('getBookings reenvía query params y filtros a /bookings/communities/:id', async () => {
    server.use(
      http.get('*/api/v1/bookings/communities/3', ({ request: req }) => {
        // Query serializada en el handler: cubre filtros de fecha, estado y orden de una sola vez.
        expect(new URL(req.url).searchParams.toString()).toBe(
          'page=1&limit=20&status=PENDING&date_from=2026-12-01&date_to=2026-12-31&sort=booking_date&order=asc',
        );
        return envelope({ bookings: [], page: 1, limit: 20, total: 0, total_pages: 0 });
      }),
    );
    // El id de comunidad va en la ruta; todo lo demás son query params.
    const data = await getBookings(3, {
      page: 1,
      limit: 20,
      status: 'PENDING',
      date_from: '2026-12-01',
      date_to: '2026-12-31',
      sort: 'booking_date',
      order: 'asc',
    });
    expect(data.bookings).toEqual([]);
  });

  // space_name y booking_date son obligatorios: sin ellos el backend rechaza la llamada.
  it('getAvailability envía los query params obligatorios y devuelve las franjas ocupadas', async () => {
    server.use(
      http.get('*/api/v1/bookings/availability/communities/3', ({ request: req }) => {
        // Se parsea la URL para leer cada parámetro obligatorio por separado.
        const url = new URL(req.url);
        expect(url.searchParams.get('space_name')).toBe('Salón de actos');
        expect(url.searchParams.get('booking_date')).toBe('2026-12-10');
        // El id numérico se serializa como cadena: en una query no viajan numbers.
        expect(url.searchParams.get('exclude_booking_id')).toBe('7');
        return envelope({
          availability: {
            space_name: 'Salón de actos',
            booking_date: '2026-12-10',
            occupied: [{ id_booking: 4, start_time: '18:00:00', end_time: '20:00:00', status: 'CONFIRMED' }],
          },
        });
      }),
    );
    const data = await getAvailability(3, {
      space_name: 'Salón de actos',
      booking_date: '2026-12-10',
      exclude_booking_id: 7,
    });
    // La franja ocupada es lo que la vista pintará como tramo no disponible.
    expect(data.availability.occupied).toHaveLength(1);
    expect(data.availability.occupied[0].status).toBe('CONFIRMED');
  });

  // Alta con 201 y lectura del campo booking dentro de data.
  it('createBooking envía el cuerpo a POST /bookings/communities/:id con 201', async () => {
    server.use(
      http.post('*/api/v1/bookings/communities/3', async ({ request: req }) => {
        // Cuerpo de alta completo, con horario, y sin claves añadidas.
        expect(await req.json()).toEqual({
          space_name: 'Pista de pádel',
          booking_date: '2026-12-15',
          start_time: '10:00',
          end_time: '11:00',
        });
        // 201 con la reserva en PENDING: quién la confirma es el backend, no el cliente.
        return envelope({ booking: { id_booking: 7, status: 'PENDING' } }, 201);
      }),
    );
    await expect(
      createBooking(3, {
        space_name: 'Pista de pádel',
        booking_date: '2026-12-15',
        start_time: '10:00',
        end_time: '11:00',
      }),
    ).resolves.toEqual({ booking: { id_booking: 7, status: 'PENDING' } });
  });

  // Tres operaciones sobre el mismo recurso: cada una con su método y ruta exactos.
  it('getBooking, updateBooking y changeBookingStatus apuntan al recurso correcto', async () => {
    // Detalle, edición de horario y resolución de estado sobre /bookings/7.
    server.use(
      http.get('*/api/v1/bookings/7', () => envelope({ booking: { id_booking: 7 } })),
      http.patch('*/api/v1/bookings/7', async ({ request: req }) => {
        expect(await req.json()).toEqual({ start_time: '10:30' });
        return envelope({ booking: { id_booking: 7, start_time: '10:30:00' } });
      }),
      http.patch('*/api/v1/bookings/7/status', async ({ request: req }) => {
        // La resolución de estado vive en /status, separada de la edición.
        expect(await req.json()).toEqual({ status: 'CONFIRMED' });
        return envelope({ booking: { id_booking: 7, status: 'CONFIRMED' } });
      }),
    );
    await expect(getBooking(7)).resolves.toEqual({ booking: { id_booking: 7 } });
    await expect(updateBooking(7, { start_time: '10:30' })).resolves.toEqual({
      // El backend normaliza la hora a HH:mm:ss: este test fija ese contrato.
      booking: { id_booking: 7, start_time: '10:30:00' },
    });
    await expect(changeBookingStatus(7, 'CONFIRMED')).resolves.toEqual({
      booking: { id_booking: 7, status: 'CONFIRMED' },
    });
  });

  // El backend responde con la reserva cancelada, no con { deleted: true }.
  it('cancelBooking usa DELETE y devuelve la reserva cancelada (no { deleted })', async () => {
    server.use(
      // DELETE aquí significa cancelar, no borrar la fila de la base de datos.
      http.delete('*/api/v1/bookings/7', () =>
        envelope({ booking: { id_booking: 7, status: 'CANCELLED' } }),
      ),
    );
    // Devuelve la reserva con status CANCELLED, no un { deleted: true }.
    await expect(cancelBooking(7)).resolves.toEqual({
      booking: { id_booking: 7, status: 'CANCELLED' },
    });
  });
});
