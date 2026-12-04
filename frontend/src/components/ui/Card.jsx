import { useId } from 'react';
import styles from './Card.module.css';

/**
 * Tarjeta (superficie) del kit de UI.
 *
 * Superficie blanca con borde de 1 px, radio de 16 px (`--radius-xl`, según
 * la spec de `frontend-rules.md` y el prototipo), sombra de nivel 1 y
 * padding de 24 px (`space-lg`).
 *
 * Se renderiza como `<div>` deliberadamente: un `<header>`/`<footer>` anidados
 * sin sección propia se convertirían en landmarks `banner`/`contentinfo` y
 * duplicarían los del `AppLayout`. Si la tarjeta necesita encabezado semántico,
 * el consumidor lo aporta con `titleAs`.
 *
 * @param {Object} props
 * @param {import('react').ReactNode} [props.title] - Título de la tarjeta.
 * @param {keyof JSX.IntrinsicElements} [props.titleAs='h3'] - Etiqueta del título
 *   (`'h2'`, `'h3'`… según la jerarquía de la vista).
 * @param {import('react').ReactNode} [props.footer] - Bloque inferior separado
 *   por una línea de 1 px.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {import('react').ReactNode} props.children - Contenido de la tarjeta.
 * @returns {JSX.Element} Contenedor de tarjeta accesible.
 */
export default function Card({
  title,
  titleAs: Heading = 'h3',
  footer,
  className,
  children,
}) {
  const titleId = useId();
  const classes = [styles.card, className].filter(Boolean).join(' ');

  return (
    <div className={classes} aria-labelledby={title ? titleId : undefined}>
      {title ? (
        <div className={styles.header}>
          <Heading className={styles.title} id={titleId}>
            {title}
          </Heading>
        </div>
      ) : null}

      <div className={styles.body}>{children}</div>

      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </div>
  );
}
