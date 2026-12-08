import { useAuth } from "../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.jsx";
import CommunityMetrics from "./dashboard/CommunityMetrics.jsx";
import KpiGrid from "./dashboard/KpiGrid.jsx";
import NextEvent from "./dashboard/NextEvent.jsx";
import QuickActions from "./dashboard/QuickActions.jsx";
import Welcome from "./dashboard/Welcome.jsx";
import styles from "./Dashboard.module.css";

/**
 * Panel de inicio del usuario autenticado (ruta índice `/`).
 *
 *
 * @returns {JSX.Element} Sección de inicio con un único `h1`.
 */
export default function Dashboard() {
  useDocumentTitle("Inicio");
  const { user, role } = useAuth();

  return (
    <div className={styles.dashboard}>
      <Welcome name={user?.name} userRole={role} />

      {}
      <KpiGrid />
      <NextEvent />

      {}
      <CommunityMetrics />

      {}
      <QuickActions />
    </div>
  );
}
