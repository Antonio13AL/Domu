-- ==============================================================
-- 007_spaces.sql
-- Catálogo de espacios comunes:
--
--   · Tabla ÚNICA para todas las comunidades: cada fila referencia
--     su comunidad con `id_community`.
--   · Columnas del catálogo: capacidad, equipamiento, horario
--     (`open_time`/`close_time`), `slot_minutes` (duración del
--     turno, "Turno 01 · 90 min"), `price` y `deposit` (tarifa y
--     fianza en €) y `weekly_quota` (cupo semanal; `NULL` = sin
--     límite).
--   · El nombre es único por comunidad (`uq_spaces_community_name`):
--     `bookings.space_name` (hoy `VARCHAR` libre) pasará a
--     validarse contra este catálogo.
--   · `ON DELETE RESTRICT`: no se puede borrar una comunidad con
--     espacios sin vaciar antes su catálogo (consistente con
--     `bookings`).
--
-- Charset/collation heredados de la tabla; el runner la registra
-- con checksum, así que la segunda ejecución no la vuelve a
-- aplicar.
-- ==============================================================

CREATE TABLE spaces (
  id_space          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  id_community      BIGINT UNSIGNED  NOT NULL,
  name              VARCHAR(100)     NOT NULL,
  capacity          SMALLINT UNSIGNED NOT NULL,
  equipment         VARCHAR(255)     NULL,
  open_time         TIME             NULL,
  close_time        TIME             NULL,
  slot_minutes      SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  price             DECIMAL(8,2)     NOT NULL DEFAULT 0.00,
  deposit           DECIMAL(8,2)     NOT NULL DEFAULT 0.00,
  weekly_quota      SMALLINT UNSIGNED NULL,
  is_active         TINYINT(1)       NOT NULL DEFAULT 1,
  created_at        TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_space),
  KEY idx_spaces_community_active (id_community, is_active),
  UNIQUE KEY uq_spaces_community_name (id_community, name),
  CONSTRAINT chk_spaces_capacity CHECK (capacity >= 1),
  CONSTRAINT chk_spaces_slot_minutes CHECK (slot_minutes >= 15 AND slot_minutes <= 720),
  CONSTRAINT chk_spaces_price CHECK (price >= 0),
  CONSTRAINT chk_spaces_deposit CHECK (deposit >= 0),
  CONSTRAINT chk_spaces_weekly_quota CHECK (weekly_quota IS NULL OR weekly_quota >= 1),
  CONSTRAINT chk_spaces_hours CHECK (
    (open_time IS NULL AND close_time IS NULL)
    OR (open_time IS NOT NULL AND close_time IS NOT NULL AND open_time < close_time)
  ),
  CONSTRAINT fk_spaces_communities FOREIGN KEY (id_community)
    REFERENCES communities (id_community) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
