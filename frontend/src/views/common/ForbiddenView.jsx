import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.jsx';
import styles from './ForbiddenView.module.css';

/**
 * Vista `403`: acceso denegado por rol o por pertenencia al recurso.
 *
 * Se sirve desde la ruta `/403` y es el destino de `AllowedRoles`,
 * `CommunityGuard` y `OwnerGuard`.
 * Un único `h1` por vista y enlace de vuelta al inicio.
 *
 * @returns {JSX.Element} Bloque de error 403.
 */
export default function ForbiddenView() {
  useDocumentTitle('Acceso denegado');

  return (
    <section className={styles['error-view']} aria-labelledby="forbidden-title">
      <p className={styles.code} aria-hidden="true">
        403
      </p>
      <h1 id="forbidden-title" className={styles.title}>
        Acceso denegado
      </h1>
      <p className={styles.description}>
        Tu rol no tiene permiso para consultar esta sección. Si crees que se trata de un error,
        contacta con el presidente de la comunidad.
      </p>
      <Link className={styles.action} to="/">
        Volver al inicio
      </Link>
    </section>
  );
}
