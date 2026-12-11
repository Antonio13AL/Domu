-- ==============================================================
-- 006_communities_unit_count.sql
-- Nº de unidades del conjunto:
--
--   · `communities.unit_count` — "Madrid -> 128 Unidades".
--     Anulable: `NULL` = no informado.
--
-- Charset/collation heredados de la tabla; el runner la registra
-- con checksum, así que la segunda ejecución no la vuelve a
-- aplicar.
-- ==============================================================

ALTER TABLE communities
  ADD COLUMN unit_count INT UNSIGNED NULL AFTER postal_code;
