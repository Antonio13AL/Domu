-- ==============================================================
-- 004_issue_fields.sql
-- Ampliación de `issues` para la vista de incidencias:
--
--   · `location`            -> espacio afectado ("Garaje Planta -1").
--   · `assigned_technician` -> empresa/técnico responsable
--                              ("Talleres Garaje Sur SL"), asignado
--                              por el presidente.
--
-- Ambas columnas anulables: las filas existentes quedan en NULL y
-- el alta no obliga a rellenarlas. No son palabras reservadas en
-- MySQL 8.4; charset y collation se heredan de la tabla (`utf8mb4` /
-- `utf8mb4_0900_ai_ci`). El runner las registra con checksum, así
-- que la segunda ejecución no las vuelve a aplicar.
-- ==============================================================

ALTER TABLE issues
  ADD COLUMN location VARCHAR(100) NULL AFTER category,
  ADD COLUMN assigned_technician VARCHAR(100) NULL AFTER status;
