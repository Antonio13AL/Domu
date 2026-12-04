import { useAuth } from "../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.jsx";
import styles from "./Dashboard.module.css";

/**
 * Panel de inicio del usuario autenticado (ruta índice `/`).
 *
 * Vista mínima funcional: restablece el punto de montaje que el árbol de
 * rutas importa con `React.lazy` y que desapareció del árbol el
 * 2026-12-04, dejando el build y las suites de rutas sin poder ejecutarse.
 *
 * @returns {JSX.Element} Sección de inicio con un único `h1`.
 */
export default function Dashboard() {
  useDocumentTitle("Inicio");
  const { user, role } = useAuth();

  const greeting = user?.name ? `Hola, ${user.name}` : "Hola";
  const roleLabel = role === "PRESIDENT" ? "Presidente" : "Vecino";

  return (
    <section className={styles.dashboard} aria-labelledby="dashboard-title">
      <p className={styles.eyebrow}>{roleLabel}</p>
      <h1 id="dashboard-title" className={styles.title}>
        {greeting}
      </h1>
      <p className={styles.lead}>
        Aquí encontrarás el resumen de tu comunidad: incidencias, reuniones y
        reservas en un solo lugar.
      </p>
    </section>
  );
}
