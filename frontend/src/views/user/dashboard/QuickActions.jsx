import { Link } from "react-router-dom";
import styles from "./QuickActions.module.css";

/**
 * Accesos rápidos del panel.
 *
 *
 * @param {Object} [props]
 * @param {Array<{to: string, label: string}>} [props.actions] - Enlaces
 *   a mostrar; vacío o sin datos → la sección no se renderiza.
 * @returns {JSX.Element|null} Navegación de accesos rápidos o `null`.
 */
export default function QuickActions({ actions }) {
  if (!actions || actions.length === 0) return null;

  return (
    <nav className={styles.nav} aria-labelledby="quick-actions-title">
      <h2 id="quick-actions-title" className={styles.title}>
        Accesos rápidos
      </h2>
      <ul className={styles.list}>
        {actions.map((action) => (
          <li key={action.to} className={styles.item}>
            <Link className={styles.link} to={action.to}>
              {action.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
