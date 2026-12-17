-- Migración 011_bookings_status_in_progress.sql — Estados de reserva reducidos a tres:
--   · `IN_PROGRESS` ("En curso"): nace así toda reserva nueva.
--   · `COMPLETED` ("Completada"): la asigna el sistema al superar `end_time` (cambio automático en lectura).
--   · `CANCELLED` ("Cancelada"): la ponen el presidente (cuando quiera) o el autor (antes de que empiece).
--   · Mapeo de los datos existentes:
--       PENDING    → IN_PROGRESS
--       CONFIRMED  → IN_PROGRESS
--       REJECTED   → CANCELLED
--       CANCELLED  → CANCELLED (sin cambios)
--   · Orden: PRIMERO se retira el CHECK antiguo (no admite los valores nuevos), después se migran los datos y por último se añade la restricción con los tres estados.
-- Charset/collation heredados de la tabla; el runner la registra con checksum, así que la segunda ejecución no la vuelve a aplicar.

-- Orden importante: el CHECK antiguo no admite los valores nuevos, así que PRIMERO se retira, DESPUÉS se migran los datos y POR ÚLTIMO se añade la restricción con los tres estados.

-- 1) Retirar el CHECK antiguo.
ALTER TABLE bookings
  DROP CHECK chk_bookings_status;

-- 2) Datos existentes al vocabulario nuevo.
UPDATE bookings
  SET status = 'IN_PROGRESS'
  WHERE status IN ('PENDING', 'CONFIRMED');

UPDATE bookings
  SET status = 'CANCELLED'
  WHERE status = 'REJECTED';

-- 3) Restricción de dominio con los tres estados.
ALTER TABLE bookings
  ADD CONSTRAINT chk_bookings_status
    CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'CANCELLED'));
