-- ==============================================================
-- 005_issue_updates.sql
-- Historial de actualizaciones de una incidencia:
--
--   · Cada fila es un comentario/actualización de la vista de
--     incidencias ("Escribir una actualización o instrucción
--     oficial...").
--   · El historial es de solo inserción: la API no lo edita ni lo
--     borra.
--   · `ON DELETE CASCADE` sobre `issues`: al eliminar la incidencia
--     (presidente) su historial desaparece con ella. El autor de la
--     actualización se protege con `RESTRICT`.
--   · `comment` entre comillas invertidas por prudencia (colisión
--     con la sintaxis `COMMENT` de MySQL).
-- ==============================================================

CREATE TABLE issue_updates (
  id_issue_update  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_issue         BIGINT UNSIGNED NOT NULL,
  id_user          BIGINT UNSIGNED NOT NULL,
  `comment`        VARCHAR(500)    NOT NULL,
  created_at       TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_issue_update),
  KEY idx_issue_updates_issue_created (id_issue, created_at),
  KEY idx_issue_updates_user (id_user),
  CONSTRAINT fk_issue_updates_issues FOREIGN KEY (id_issue)
    REFERENCES issues (id_issue) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_issue_updates_users FOREIGN KEY (id_user)
    REFERENCES users (id_user) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
