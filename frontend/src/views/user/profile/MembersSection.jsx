import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  getMembers,
  removeMember,
  updateMember,
} from "../../../api/communitiesApi.js";
import { isApiError } from "../../../api/client.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import ConfirmDialog from "../../../components/ui/ConfirmDialog.jsx";
import DataTable from "../../../components/ui/DataTable.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Input from "../../../components/ui/Input.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useConfirm } from "../../../hooks/useConfirm.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import { getRoleLabel } from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import { validateMemberUpdate } from "../../../utils/validators.js";
import AddMemberModal from "./AddMemberModal.jsx";
import styles from "./MembersSection.module.css";

/** Tamaño de página por defecto del listado de miembros. */
const DEFAULT_LIMIT = 20;

/** Variante de `Badge` por rol (azul para la presidencia). */
const ROLE_VARIANTS = Object.freeze({
  NEIGHBOR: "neutral",
  PRESIDENT: "info",
});

/**
 * Celda de vivienda con edición en línea (solo presidencia).
 *
 * Muestra el valor y, en modo edición, un `Input` del kit con
 * guardar/cancelar. La validación espeja `validateMemberUpdate`
 * (≤ 50 caracteres) y los errores —de cliente o del servidor— se
 * muestran en la propia celda con `role="alert"`.
 *
 * @param {Object} props
 * @param {number|string} props.communityId - Comunidad activa.
 * @param {object} props.member - Miembro de la fila.
 * @param {() => void} props.onSaved - Vivienda guardada (recarga la lista).
 * @returns {JSX.Element} Celda con valor o editor.
 */
function HousingCell({ communityId, member, onSaved }) {
  const showToast = useUiStore((state) => state.showToast);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  function startEditing() {
    setValue(member.housing ?? "");
    setError(null);
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
    setError(null);
  }

  async function save() {
    if (saving) return;

    const clientErrors = validateMemberUpdate({ housing: value });
    if (Object.keys(clientErrors).length > 0) {
      setError(clientErrors.housing);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await updateMember(communityId, member.id_user, value.trim() || null);
      showToast({ message: "Vivienda actualizada", type: "success" });
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(
        isApiError(err) ? err.message : "No se pudo actualizar la vivienda.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <span className={styles["housing-value"]}>
        <span>{member.housing || "—"}</span>
        <Button variant="ghost" onClick={startEditing}>
          Editar
        </Button>
      </span>
    );
  }

  return (
    <span className={styles["housing-editor"]}>
      <span className={styles["housing-field"]}>
        <Input
          aria-label={`Vivienda de ${member.name} ${member.surname}`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={saving}
        />
      </span>
      <Button variant="primary" onClick={save} disabled={saving}>
        {saving ? "Guardando…" : "Guardar"}
      </Button>
      <Button variant="ghost" onClick={cancel} disabled={saving}>
        Cancelar
      </Button>
      {error ? (
        <span className={styles["cell-error"]} role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Sección «Miembros» del perfil (`GET /communities/:id/members`).
 *
 * Listado paginado con la URL como estado (`page`/`limit`), como el
 * resto de listas del proyecto. Con rol `PRESIDENT` se habilita la
 * gestión: alta mediante `AddMemberModal`, baja con `ConfirmDialog`
 * (`useConfirm`) y edición en línea de la vivienda; la propia fila
 * no ofrece desvincularse (evita perder la presidencia por error).
 * Sin comunidad activa la sección no se renderiza (0 peticiones).
 *
 * @returns {JSX.Element|null} Sección de miembros o `null`.
 */
export default function MembersSection() {
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const { role, user } = useAuth();
  const isPresident = role === ROLES.PRESIDENT;
  const showToast = useUiStore((state) => state.showToast);
  const { confirm, dialogProps } = useConfirm();

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Number(searchParams.get("limit")) || DEFAULT_LIMIT);

  const fetchMembers = useCallback(
    (options, requestedPage, requestedLimit) =>
      getMembers(
        communityId,
        { page: requestedPage, limit: requestedLimit },
        options,
      ),
    [communityId],
  );
  const {
    data,
    loading,
    error,
    execute,
  } = useApi(fetchMembers, { immediate: false });

  const [addOpen, setAddOpen] = useState(false);

  // La URL manda: cada cambio de página/límite reconsulta con
  // cancelación de la petición anterior (useApi).
  useEffect(() => {
    if (!communityId) return;
    execute(page, limit);
  }, [communityId, page, limit, execute]);

  /** Escribe en la URL conservando el resto de parámetros. */
  const updateParams = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });
    setSearchParams(next);
  };

  const goToPage = (nextPage) => updateParams({ page: nextPage });
  const changeLimit = (nextLimit) =>
    updateParams({ limit: nextLimit, page: 1 });
  const refetch = () => execute(page, limit);

  /** Desvincula a un miembro tras confirmar (patrón `useConfirm`). */
  async function requestRemove(member) {
    const confirmed = await confirm(
      `¿Desvincular a ${member.name} ${member.surname} de la comunidad? Dejará de tener acceso a sus datos; la cuenta no se elimina.`,
      {
        title: "Desvincular miembro",
        confirmLabel: "Desvincular",
      },
    );
    if (!confirmed) return;

    try {
      await removeMember(communityId, member.id_user);
      showToast({ message: "Miembro desvinculado", type: "success" });
      refetch();
    } catch (err) {
      showToast({
        message: isApiError(err)
          ? err.message
          : "No se pudo desvincular al miembro.",
        type: "error",
      });
    }
  }

  // Sin comunidad no hay listado ni acciones (la vista madre ya
  // muestra su `EmptyState` correspondiente).
  if (!communityId) return null;

  const columns = [
    {
      key: "name",
      header: "Miembro",
      primary: true,
      render: (row) =>
        `${row.name ?? ""} ${row.surname ?? ""}`.trim() || "—",
    },
    {
      key: "housing",
      header: "Vivienda",
      render: (row) =>
        isPresident ? (
          <HousingCell
            communityId={communityId}
            member={row}
            onSaved={refetch}
          />
        ) : (
          row.housing || "—"
        ),
    },
    {
      key: "role",
      header: "Rol",
      render: (row) => (
        <Badge variant={ROLE_VARIANTS[row.role] ?? "neutral"}>
          {getRoleLabel(row.role)}
        </Badge>
      ),
    },
  ];

  if (isPresident) {
    columns.push({
      key: "actions",
      header: "Gestión",
      actions: true,
      align: "end",
      render: (row) =>
        row.id_user !== user?.id_user ? (
          <Button variant="ghost" onClick={() => requestRemove(row)}>
            Desvincular
          </Button>
        ) : (
          <span className={styles["self-note"]}>Tu cuenta</span>
        ),
    });
  }

  return (
    <div className={styles.section}>
      <div className={styles["list-header"]}>
        <h2 className={styles["list-title"]}>Miembros</h2>
        <div className={styles["list-meta"]}>
          {data ? (
            <Badge variant="neutral">
              {`${data.total} ${data.total === 1 ? "miembro" : "miembros"}`}
            </Badge>
          ) : null}
          {isPresident ? (
            <Button variant="primary" onClick={() => setAddOpen(true)}>
              Vincular miembro
            </Button>
          ) : null}
        </div>
      </div>

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={refetch}
        isEmpty={(value) => !value?.members?.length}
        empty={
          <EmptyState title="Sin miembros">
            Todavía no hay miembros vinculados a esta comunidad.
          </EmptyState>
        }
      >
        {(value) => (
          <>
            <DataTable
              columns={columns}
              rows={value.members}
              rowKey="id_user"
              caption="Miembros de la comunidad"
            />
            <Pagination
              page={value.page}
              totalPages={value.total_pages}
              total={value.total}
              limit={value.limit}
              onPageChange={goToPage}
              onLimitChange={changeLimit}
              limits={[10, 20, 50]}
              disabled={loading}
            />
          </>
        )}
      </AsyncState>

      <ConfirmDialog {...dialogProps} />
      {isPresident ? (
        <AddMemberModal
          open={addOpen}
          communityId={communityId}
          onClose={() => setAddOpen(false)}
          onAdded={() => {
            setAddOpen(false);
            refetch();
          }}
        />
      ) : null}
    </div>
  );
}
