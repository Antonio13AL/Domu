-- Migración 012_meetings_completed.sql — Estados de reunión: `CLOSED` pasa a `COMPLETED` ("Completada") para el vocabulario compartido con las reservas, y el sistema avanza las juntas por reloj:
--   · `SCHEDULED` → `IN_PROGRESS` cuando llega `date` + `start_time`.
--   · (`SCHEDULED` | `IN_PROGRESS`) → `COMPLETED` cuando pasa
--     `date` + `end_time`.
--   · `CANCELLED` es terminal: el avance automático nunca la toca. Mapeo de los datos existentes:
--       CLOSED → COMPLETED (sin cambios para el resto)
-- Charset/collation heredados de la tabla; el runner la registra con checksum, así que la segunda ejecución no la vuelve a aplicar. Orden: PRIMERO se retira el CHECK antiguo (no admite `COMPLETED`), después se migran los datos y por último se añade la restricción con los cuatro estados. 1) Retirar el CHECK antiguo.
ALTER TABLE meetings
  DROP CHECK chk_meetings_state;
-- 2) Datos existentes al vocabulario nuevo.
UPDATE meetings
  SET state = 'COMPLETED'
  WHERE state = 'CLOSED';
-- 3) Restricción de dominio con los cuatro estados.
ALTER TABLE meetings
  ADD CONSTRAINT chk_meetings_state
    CHECK (state IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'));
