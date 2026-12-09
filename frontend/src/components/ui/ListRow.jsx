import styles from "./ListRow.module.css";

/**
 * Fila de lista del kit de UI.
 *
 * Absorbe el chrome repetido de las listas del panel y de futuros
 * listados: fondo recesivo, borde, radio, hover, bloque de texto
 * truncable y tramo final alineado a la derecha. El contenido
 * diferenciado va por props: `lead` (icono en cuadro, avatar,
 * casilla de fecha…), `title`, `meta` y `trailing` (insignia,
 * hora, acción…).
 *
 * Se renderiza como `<li>`: debe usarse dentro de `<ul>`/`<ol>`.
 *
 * @param {Object} props
 * @param {import('react').ReactNode} [props.lead] - Elemento inicial
 *   (decorativo si es un icono: el texto nombra la fila).
 * @param {import('react').ReactNode} props.title - Título de la fila.
 * @param {import('react').ReactNode} [props.meta] - Subtítulo o metadato.
 * @param {import('react').ReactNode} [props.trailing] - Elemento final
 *   (insignia, hora, enlace de acción…).
 * @param {string} [props.className] - Clase adicional (p. ej. fila
 *   destacada del consumidor).
 * @returns {JSX.Element} Fila de lista accesible.
 */
export default function ListRow({ lead, title, meta, trailing, className }) {
  const classes = [styles.row, className].filter(Boolean).join(" ");
  return (
    <li className={classes}>
      {lead ? <span className={styles.lead}>{lead}</span> : null}
      <span className={styles.body}>
        <span className={styles.title}>{title}</span>
        {meta ? <span className={styles.meta}>{meta}</span> : null}
      </span>
      {trailing ? <span className={styles.trailing}>{trailing}</span> : null}
    </li>
  );
}
