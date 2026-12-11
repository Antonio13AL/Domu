/**
 * Constantes de dominio compartidas por las vistas.
 *
 * En este fichero viven los catálogos y umbrales que el backend no
 * expone como recurso. Los valores de reserva replican las reglas
 * del modelo del servidor (`space_name` de texto libre, duración entre
 * 30 y 240 minutos y hasta 30 días de antelación): si cambian allí,
 * deben cambiar aquí.
 */

/**
 * Catálogo de espacios comunes ofertados por la comunidad (hardcoded).
 *
 * @type {readonly {name: string, detail: string, capacity: number}[]}
 */
export const BOOKING_SPACES = Object.freeze([
  { name: 'Pádel Cristal 1', detail: 'Pista panorámica', capacity: 4 },
  { name: 'Pádel Césped 2', detail: 'Césped sintético', capacity: 4 },
  { name: 'Sala Gourmet', detail: 'Cocina y bodega', capacity: 16 },
  { name: 'Piscina & Solárium', detail: 'Climatizada', capacity: 40 },
  { name: 'Gimnasio & Sauna', detail: 'Acceso con tarjeta', capacity: 12 },
]);

/** Longitud de cada turno de la rejilla diaria (minutos). */
export const BOOKING_SLOT_MINUTES = 90;

/** Primera hora ofrecida por la rejilla (`HH:mm`). */
export const BOOKING_DAY_START = '08:00';

/** Última hora de cierre admitida por la rejilla (`HH:mm`). */
export const BOOKING_DAY_END = '22:30';

/** Días máximos de antelación para una reserva (espejo del backend). */
export const BOOKING_MAX_ADVANCE_DAYS = 30;

/** Duración mínima admitida por el servidor (minutos). */
export const BOOKING_MIN_DURATION_MINUTES = 30;

/** Duración máxima admitida por el servidor (minutos). */
export const BOOKING_MAX_DURATION_MINUTES = 240;

/** Límites de página ofrecidos en los listados paginados. */
export const PAGE_LIMITS = Object.freeze([10, 20, 50]);
