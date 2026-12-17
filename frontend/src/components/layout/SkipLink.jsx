import styles from './SkipLink.module.css';

/**
 * Enlace "saltar al contenido".
 *
 * @param {Object} [props]
 * @param {string} [props.targetId='main-content'] - Id del elemento destino.
 * @param {import('react').ReactNode} [props.children] - Texto del enlace.
 * @returns {JSX.Element} Enlace de salto accesible.
 */
export default function SkipLink({ targetId = 'main-content', children = 'Saltar al contenido principal' }) {
  return (
    <a className={styles['skip-link']} href={`#${targetId}`}>
      {children}
    </a>
  );
}
