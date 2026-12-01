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
  it('getBookings reenvía query params y filtros a /bookings/communities/:id', async () => {
    server.use(
      http.get('*/api/v1/bookings/communities/3', ({ request: req }) => {
        expect(new URL(req.url).searchParams.toString()).toBe(
          'page=1&limit=20&status=PENDING&date_from=2026-12-01&date_to=2026-12-31&sort=booking_date&order=asc',
        );
        return envelope({ bookings: [], page: 1, limit: 20, total: 0, total_pages: 0 });
      }),
    );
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

  it('getAvailability envía los query params obligatorios y devuelve las franjas ocupadas', async () => {
    server.use(
      http.get('*/api/v1/bookings/availability/communities/3', ({ request: req }) => {
        const url = new URL(req.url);
        expect(url.searchParams.get('space_name')).toBe('Salón de actos');
        expect(url.searchParams.get('booking_date')).toBe('2026-12-10');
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
    expect(data.availability.occupied).toHaveLength(1);
    expect(data.availability.occupied[0].status).toBe('CONFIRMED');
  });

  it('createBooking envía el cuerpo a POST /bookings/communities/:id con 201', async () => {
    server.use(
      http.post('*/api/v1/bookings/communities/3', async ({ request: req }) => {
        expect(await req.json()).toEqual({
          space_name: 'Pista de pádel',
          booking_date: '2026-12-15',
          start_time: '10:00',
          end_time: '11:00',
        });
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

  it('getBooking, updateBooking y changeBookingStatus apuntan al recurso correcto', async () => {
    server.use(
      http.get('*/api/v1/bookings/7', () => envelope({ booking: { id_booking: 7 } })),
      http.patch('*/api/v1/bookings/7', async ({ request: req }) => {
        expect(await req.json()).toEqual({ start_time: '10:30' });
        return envelope({ booking: { id_booking: 7, start_time: '10:30:00' } });
      }),
      http.patch('*/api/v1/bookings/7/status', async ({ request: req }) => {
        expect(await req.json()).toEqual({ status: 'CONFIRMED' });
        return envelope({ booking: { id_booking: 7, status: 'CONFIRMED' } });
      }),
    );
    await expect(getBooking(7)).resolves.toEqual({ booking: { id_booking: 7 } });
    await expect(updateBooking(7, { start_time: '10:30' })).resolves.toEqual({
      booking: { id_booking: 7, start_time: '10:30:00' },
    });
    await expect(changeBookingStatus(7, 'CONFIRMED')).resolves.toEqual({
      booking: { id_booking: 7, status: 'CONFIRMED' },
    });
  });

  it('cancelBooking usa DELETE y devuelve la reserva cancelada (no { deleted })', async () => {
    server.use(
      http.delete('*/api/v1/bookings/7', () =>
        envelope({ booking: { id_booking: 7, status: 'CANCELLED' } }),
      ),
    );
    await expect(cancelBooking(7)).resolves.toEqual({
      booking: { id_booking: 7, status: 'CANCELLED' },
    });
  });
});
