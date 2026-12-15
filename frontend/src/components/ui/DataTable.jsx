import styles from './DataTable.module.css';

/**
 * Tabla de datos del kit de UI con variante tarjetas para móvil.
 *
 * Renderiza dos variantes en el mismo montaje y el CSS decide cuál
 * se ve: `<table>` (cabeceras con `scope="col"`, filas de 56 px y
 * cabecera pegajosa con `maxHeight`) por encima de 768 px, y una
 * lista de tarjetas (`<ul>` con `<dl>` etiqueta/valor) por debajo.
 * Así cada modo conserva su semántica nativa sin hacks de `display`
 * sobre elementos de tabla (que en algunos navegadores eliminan el
 * rol implícito).
 *
 *
 * @param {Object} props
 * @param {{key: string, header: import('react').ReactNode, align?: 'start'|'center'|'end', width?: string, render?: (row: object, index: number) => import('react').ReactNode, mobileLabel?: string, actions?: boolean, primary?: boolean}[]} props.columns
 *   Definición de columnas (obligatoria y no vacía).
 * @param {object[]} props.rows - Filas a pintar.
 * @param {string | ((row: object, index: number) => string|number)} [props.rowKey]
 *   Campo clave o función; por defecto el índice.
 * @param {string} [props.caption] - Nombre accesible oculto de la tabla
 *   (también etiqueta la lista de tarjetas).
 * @param {string} [props.emptyMessage] - Mensaje mostrado sin filas.
 * @param {string} [props.maxHeight] - Altura máxima (p. ej. `'24rem'`)
 *   que activa el desplazamiento interno y con él la cabecera fija.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element|null} Tabla y variante tarjetas accesibles.
 */
export default function DataTable({
  columns = [],
  rows = [],
  rowKey,
  caption,
  emptyMessage,
  maxHeight,
  className,
  rowClassName,
}) {
  if (columns.length === 0) return null;

  /** Valor de una celda: `render` de la columna o el campo de la fila. */
  const getCell = (column, row, index) =>
    column.render ? column.render(row, index) : row[column.key];

  /** Clave de React de una fila (estable entre ambas variantes). */
  const getKey = (row, index) => {
    if (typeof rowKey === 'function') return rowKey(row, index);
    if (typeof rowKey === 'string') return row[rowKey] ?? index;
    return index;
  };

  const primaryColumn = columns.find((column) => column.primary) ?? columns[0];
  const actionsColumn = columns.find((column) => column.actions);
  const fieldColumns = columns.filter(
    (column) => column !== primaryColumn && column !== actionsColumn,
  );

  const wrapperClasses = [
    styles.wrapper,
    maxHeight ? styles['wrapper--scroll'] : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={wrapperClasses}
      style={maxHeight ? { maxHeight } : undefined}
    >
      {/* Variante tabla (≥ 768 px) */}
      <table className={styles.table}>
        {caption ? <caption className={styles.caption}>{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={styles.th}
                style={{
                  textAlign: column.align ?? 'start',
                  width: column.width,
                }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            emptyMessage ? (
              <tr>
                <td className={styles.empty} colSpan={columns.length}>
                  {emptyMessage}
                </td>
              </tr>
            ) : null
          ) : (
            rows.map((row, index) => (
              <tr
                key={getKey(row, index)}
                className={rowClassName ? rowClassName(row) : undefined}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={styles.td}
                    style={{ textAlign: column.align ?? 'start' }}
                  >
                    {getCell(column, row, index)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Variante tarjetas (< 768 px) */}
      <ul className={styles.cards} aria-label={caption || undefined}>
        {rows.length === 0 && emptyMessage ? (
          <li className={styles.empty}>{emptyMessage}</li>
        ) : (
          rows.map((row, index) => (
            <li
              key={getKey(row, index)}
              className={[
                styles.card,
                rowClassName ? rowClassName(row) : null,
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className={styles['card-title']}>
                {getCell(primaryColumn, row, index)}
              </div>
              <dl className={styles['card-fields']}>
                {fieldColumns.map((column) => (
                  <div key={column.key} className={styles['card-field']}>
                    <dt className={styles['card-label']}>
                      {column.mobileLabel ?? column.header}
                    </dt>
                    <dd className={styles['card-value']}>
                      {getCell(column, row, index)}
                    </dd>
                  </div>
                ))}
              </dl>
              {actionsColumn ? (
                <div className={styles['card-actions']}>
                  {getCell(actionsColumn, row, index)}
                </div>
              ) : null}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
