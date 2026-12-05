import { useId } from 'react';
import Button from './Button.jsx';
import Select from './Select.jsx';
import styles from './Pagination.module.css';

/**
 * Paginación de listados del kit de UI.
 *
 * Navegación `<nav>` con nombre accesible, resumen visible de
 * resultados y página actual, números en ventana (primera, última y
 * vecinas con `…`) y `aria-current="page"` en la página en curso.
 * Los extremos se deshabilitan en la primera/última página y todo el
 * control cuando `disabled` indica que el listado está cargando.
 *
 * Se empareja con `usePagination` (`page`, `totalPages`, `limit`,
 * `setLimit`); la vista decide cuándo montarlo (p. ej. ocultarlo con
 * `totalPages > 1`).
 *
 * @param {Object} props
 * @param {number} props.page - Página actual (1-based).
 * @param {number} props.totalPages - Total de páginas (0 se trata como 1).
 * @param {number} [props.total] - Total de registros (para el resumen).
 * @param {number} [props.limit] - Registros por página seleccionados.
 * @param {(page: number) => void} props.onPageChange - Cambia de página.
 * @param {(limit: number) => void} [props.onLimitChange] - Cambia el límite.
 * @param {number[]} [props.limits] - Tamaños de página ofrecidos.
 * @param {boolean} [props.disabled] - Deshabilita toda la navegación (carga).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element} Navegación de paginación accesible.
 */
export default function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  onLimitChange,
  limits,
  disabled = false,
  className,
}) {
  const limitsLabelId = useId();
  const pages = Math.max(1, totalPages);
  const isFirst = page <= 1 || disabled;
  const isLast = page >= pages || disabled;

  /** Números visibles: ventana alrededor de la actual con `…`. */
  const pageItems = [];
  if (pages <= 7) {
    for (let n = 1; n <= pages; n += 1) pageItems.push(n);
  } else {
    pageItems.push(1);
    const start = Math.max(2, page - 1);
    const end = Math.min(pages - 1, page + 1);
    if (start > 2) pageItems.push('start-ellipsis');
    for (let n = start; n <= end; n += 1) pageItems.push(n);
    if (end < pages - 1) pageItems.push('end-ellipsis');
    pageItems.push(pages);
  }

  const navClasses = [styles.nav, className].filter(Boolean).join(' ');

  return (
    <nav className={navClasses} aria-label="Paginación de resultados">
      <div className={styles.summary}>
        {total != null ? <span>{total} resultados</span> : null}
        <span>
          Página {page} de {pages}
        </span>
      </div>

      <ul className={styles.pages}>
        <li>
          <Button
            variant="ghost"
            disabled={isFirst}
            onClick={() => onPageChange(page - 1)}
          >
            <span aria-hidden="true">‹</span> Anterior
          </Button>
        </li>

        {pageItems.map((item) =>
          typeof item === 'number' ? (
            <li key={item}>
              <Button
                variant={item === page ? 'primary' : 'ghost'}
                aria-current={item === page ? 'page' : undefined}
                aria-label={`Página ${item}`}
                disabled={disabled}
                onClick={() => onPageChange(item)}
              >
                {item}
              </Button>
            </li>
          ) : (
            <li key={item} className={styles.ellipsis} aria-hidden="true">
              …
            </li>
          ),
        )}

        <li>
          <Button
            variant="ghost"
            disabled={isLast}
            onClick={() => onPageChange(page + 1)}
          >
            Siguiente <span aria-hidden="true">›</span>
          </Button>
        </li>
      </ul>

      {limits && onLimitChange ? (
        <div className={styles.limits}>
          <span id={limitsLabelId} className={styles['limits-label']}>
            Resultados por página
          </span>
          <div className={styles['limits-control']}>
            <Select
              aria-labelledby={limitsLabelId}
              value={String(limit)}
              options={limits.map((size) => ({
                value: String(size),
                label: String(size),
              }))}
              onChange={(event) => onLimitChange(Number(event.target.value))}
            />
          </div>
        </div>
      ) : null}
    </nav>
  );
}
