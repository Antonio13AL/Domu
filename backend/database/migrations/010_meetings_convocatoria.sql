-- ==============================================================
-- 010_meetings_convocatoria.sql
-- Convocatoria de las juntas:
--
--   · `number` — número de junta, correlativo por comunidad. La
--     API lo autoasigna en el alta (`MAX(number) + 1`); `NULL` en
--     las juntas anteriores a esta migración (histórico) y no es
--     editable. Único por comunidad (`uq_meetings_community_number`).
--   · `type` — `ORDINARY` (ordinaria, por defecto) o
--     `EXTRAORDINARY` (extraordinaria).
--
-- Charset/collation heredados de la tabla; el runner la registra
-- con checksum, así que la segunda ejecución no la vuelve a
-- aplicar.
-- ==============================================================

ALTER TABLE meetings
  ADD COLUMN number SMALLINT UNSIGNED NULL AFTER id_community,
  ADD COLUMN type VARCHAR(16) NOT NULL DEFAULT 'ORDINARY' AFTER number,
  ADD CONSTRAINT chk_meetings_type
    CHECK (type IN ('ORDINARY', 'EXTRAORDINARY')),
  ADD UNIQUE KEY uq_meetings_community_number (id_community, number);
