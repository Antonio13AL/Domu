import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.jsx';
import styles from './NotFoundView.module.css';

/**
 * Vista `404`: ruta inexistente (comodín `*` del árbol de rutas).
 *
 * @returns {JSX.Element} Bloque de error 404.
 */
export default function NotFoundView() {
  useDocumentTitle('Página no encontrada');

  return (
    <section className={styles['error-view']} aria-labelledby="notfound-title">
      <p className={styles.code} aria-hidden="true">
        404
      </p>
      <h1 id="notfound-title" className={styles.title}>
        Página no encontrada
      </h1>
      <p className={styles.description}>
        La dirección que has solicitado no existe o ha cambiado. Comprueba la URL o vuelve al
        inicio.
      </p>
      <Link className={styles.action} to="/">
        Volver al inicio
      </Link>
    </section>
  );
}
