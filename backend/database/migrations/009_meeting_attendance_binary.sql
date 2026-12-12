-- ==============================================================
-- 009_meeting_attendance_binary.sql
-- Asistencia binaria a las juntas:
--
--   · La asistencia del vecino pasa a ser "Asistirá" / "No asistirá".
--   · Estados nuevos: `PENDING` (sin confirmar, por defecto),
--     `ATTENDING` ("Asistirá") y `NOT_ATTENDING` ("No asistirá").
--   · Mapeo de los datos existentes:
--       ATTENDED   → ATTENDING    (asistió / asistirá)
--       ABSENT     → NOT_ATTENDING
--       EXCUSED    → NOT_ATTENDING
--   · Orden: PRIMERO se retira el CHECK antiguo (no admite los
--     valores nuevos), después se migran los datos y por último se
--     añade la restricción con los tres estados.
--
-- Charset/collation heredados de la tabla; el runner la registra
-- con checksum, así que la segunda ejecución no la vuelve a
-- aplicar.
-- ==============================================================

-- Orden importante: el CHECK antiguo no admite los valores nuevos,
-- así que PRIMERO se retira, DESPUÉS se migran los datos y POR ÚLTIMO
-- se añade la restricción con los tres estados.

-- 1) Retirar el CHECK antiguo.
ALTER TABLE meeting_attendees
  DROP CHECK chk_meeting_attendees_status;

-- 2) Datos existentes al vocabulario nuevo.
UPDATE meeting_attendees
  SET attendance_status = 'ATTENDING'
  WHERE attendance_status = 'ATTENDED';

UPDATE meeting_attendees
  SET attendance_status = 'NOT_ATTENDING'
  WHERE attendance_status IN ('ABSENT', 'EXCUSED');

-- 3) Restricción de dominio con los tres estados.
ALTER TABLE meeting_attendees
  ADD CONSTRAINT chk_meeting_attendees_status
    CHECK (attendance_status IN ('PENDING', 'ATTENDING', 'NOT_ATTENDING'));
G