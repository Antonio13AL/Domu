-- ==============================================================
-- 008_bookings_deposit.sql
-- Fianza y REF de la reserva:
--
--   · `deposit_status` — estado de la fianza:
--       NOT_REQUIRED = el espacio no tiene fianza (`spaces.deposit` = 0)
--       PENDING      = fianza pendiente (estado inicial si hay fianza)
--       PAID         = fianza pagada / retenida
--       REFUNDED     = devuelta ("Fianza Devuelta")
--     Se calcula en el alta según `spaces.deposit`.
--   · `reference` — código REF único generado en el alta
--     (`REF-XXXXXXXX`, 8 hex en mayúsculas). `NULL` en las reservas
--     históricas (anteriores a esta migración); MySQL permite varios
--     `NULL` en un índice único.
--
-- El `DEFAULT` rellena las filas existentes con `NOT_REQUIRED`.
-- Charset/collation heredados de la tabla; el runner la registra
-- con checksum, así que la segunda ejecución no la vuelve a
-- aplicar.
-- ==============================================================

ALTER TABLE bookings
  ADD COLUMN deposit_status VARCHAR(16) NOT NULL DEFAULT 'NOT_REQUIRED' AFTER status,
  ADD COLUMN reference VARCHAR(20) NULL AFTER deposit_status,
  ADD CONSTRAINT chk_bookings_deposit_status
    CHECK (deposit_status IN ('NOT_REQUIRED', 'PENDING', 'PAID', 'REFUNDED')),
  ADD UNIQUE KEY uq_bookings_reference (reference);
