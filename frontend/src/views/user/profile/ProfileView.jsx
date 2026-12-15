import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { changePassword, updateMe } from "../../../api/authApi.js";
import {
  addMember,
  getMembers,
  removeMember,
  updateMember,
} from "../../../api/communitiesApi.js";
import { isApiError } from "../../../api/client.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Avatar from "../../../components/ui/Avatar.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import Card from "../../../components/ui/Card.jsx";
import ConfirmDialog from "../../../components/ui/ConfirmDialog.jsx";
import DataTable from "../../../components/ui/DataTable.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Modal from "../../../components/ui/Modal.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import FileIcon from "../../../assets/file.svg?react";
import HomeIcon from "../../../assets/home.svg?react";
import KeyIcon from "../../../assets/key.svg?react";
import ShieldIcon from "../../../assets/shield.svg?react";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useConfirm } from "../../../hooks/useConfirm.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useAuthStore } from "../../../stores/authStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  selectCommunity,
  selectCommunityStatus,
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { getRoleLabel } from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import {
  validateMemberLink,
  validateMemberUpdate,
  validatePasswordChange,
  validateProfileUpdate,
} from "../../../utils/validators.js";
import styles from "./ProfileView.module.css";

/**
 * Perfil de usuario (`/profile`).
 *
 * @returns {JSX.Element} Perfil con un único `h1`.
 */
export default function ProfileView() {
  useDocumentTitle("Mi perfil");

  const { user } = useAuth();
  const setUser = useAuthStore((state) => state.setUser);
  const showToast = useUiStore((state) => state.showToast);

  const [name, setName] = useState(user?.name ?? "");
  const [surname, setSurname] = useState(user?.surname ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordError, setPasswordError] = useState(null);
  const [passwordSuccess, setPasswordSuccess] = useState(null);
  const [changing, setChanging] = useState(false);
  
  const [passwordOpen, setPasswordOpen] = useState(false);

  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const community = useCommunityStore(selectCommunity);
  const communityStatus = useCommunityStore(selectCommunityStatus);
  const communityError = useCommunityStore((state) => state.error);
  const loadCommunity = useCommunityStore((state) => state.loadCommunity);

  useEffect(() => {
    if (!communityId || communityStatus !== "idle") return;
    loadCommunity(communityId).catch(() => {
    });
  }, [communityId, communityStatus, loadCommunity]);

  function handleDiscard() {
    setName(user?.name ?? "");
    setSurname(user?.surname ?? "");
    setEmail(user?.email ?? "");
    setPhone(user?.phone ?? "");
    setErrors({});
    setFormError(null);
    showToast({ message: "Cambios descartados.", type: "info" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const clientErrors = validateProfileUpdate({ name, surname, email, phone });
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      const profile = await updateMe({
        name: name.trim(),
        surname: surname.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
      
      setUser(profile.user);
      setErrors({});
      
      showToast({
        message: "Tus datos personales se han actualizado correctamente.",
        type: "success",
      });
    } catch (error) {
      if (isApiError(error)) {
        const details = error.details;
        const serverErrors = Array.isArray(details?.errors)
          ? details.errors.join(" ")
          : null;
        setFormError(serverErrors ?? error.message);
        
        if (error.code === "CONFLICT") {
          setErrors((previous) => ({ ...previous, email: error.message }));
        }
      } else {
        setFormError("No se pudieron guardar los datos.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  /** Cambia la contraseña (`PATCH /auth/me/password`). */
  async function handlePasswordSubmit(event) {
    event.preventDefault();
    if (changing) return;

    const clientErrors = validatePasswordChange({
      current_password: currentPassword,
      new_password: newPassword,
      confirm: confirmPassword,
    });
    setPasswordErrors(clientErrors);
    setPasswordError(null);
    setPasswordSuccess(null);
    if (Object.keys(clientErrors).length > 0) return;

    setChanging(true);
    try {
      const result = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPasswordSuccess(
        result.message ?? "La contraseña se ha actualizado correctamente.",
      );
      setPasswordErrors({});
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      if (isApiError(error)) {
        const details = error.details;
        const serverErrors = Array.isArray(details?.errors)
          ? details.errors.join(" ")
          : null;
        setPasswordError(serverErrors ?? error.message);
        
        const field = details?.field;
        if (field === "current_password" || field === "new_password") {
          setPasswordErrors((previous) => ({
            ...previous,
            [field]: error.message,
          }));
        }
      } else {
        setPasswordError("No se pudo cambiar la contraseña.");
      }
    } finally {
      setChanging(false);
    }
  }

  const fullName = `${user?.name ?? ""} ${user?.surname ?? ""}`.trim();

  return (
    <section className={styles.view} aria-labelledby="profile-title">
      <header className={styles.header}>
        <div className={styles["header-text"]}>
          <h1 id="profile-title" className={styles.title}>
            Mi Perfil y Datos Personales
          </h1>
          <p className={styles.lead}>
            Gestiona tu información de contacto y la seguridad de acceso de tu
            cuenta.
          </p>
        </div>
        <Badge variant={user?.is_active === false ? "neutral" : "success"} dot>
          {user?.is_active === false ? "Cuenta desactivada" : "Cuenta activa"}
        </Badge>
      </header>

      <div className={styles.grid}>

        <div className={styles.column}>
          <Card className={styles.card}>
            <div className={styles["card-head"]}>
              <div className={styles["card-head-text"]}>
                <h2>Información Personal</h2>
                <p>
                  Datos de contacto vinculados a tu cuenta y a las
                  notificaciones de tu comunidad.
                </p>
              </div>
              <span className={styles["card-icon"]} aria-hidden="true">
                <FileIcon width={22} height={22} />
              </span>
            </div>

            <form
              className={styles.form}
              noValidate
              aria-busy={submitting}
              onSubmit={handleSubmit}
            >
              {formError ? (
                <Alert variant="danger" role="alert">
                  {formError}
                </Alert>
              ) : null}

              <div className={styles["form-grid"]}>
                <FormField label="Nombre" error={errors.name}>
                  {(field) => (
                    <Input
                      {...field}
                      name="name"
                      autoComplete="given-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  )}
                </FormField>

                <FormField label="Apellidos" error={errors.surname}>
                  {(field) => (
                    <Input
                      {...field}
                      name="surname"
                      autoComplete="family-name"
                      value={surname}
                      onChange={(event) => setSurname(event.target.value)}
                    />
                  )}
                </FormField>

                <FormField label="Correo electrónico" error={errors.email}>
                  {(field) => (
                    <Input
                      {...field}
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  )}
                </FormField>

                <FormField label="Teléfono móvil" error={errors.phone}>
                  {(field) => (
                    <Input
                      {...field}
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                    />
                  )}
                </FormField>
              </div>

              <div className={styles["form-actions"]}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submitting}
                  onClick={handleDiscard}
                >
                  Descartar
                </Button>
                <Button type="submit" variant="primary" className={styles["btn-primary"]} disabled={submitting}>
                  {submitting ? "Guardando…" : "Guardar Cambios"}
                </Button>
              </div>
            </form>
          </Card>

          <Card className={styles.card}>
            <div className={styles["card-head"]}>
              <div className={styles["card-head-text"]}>
                <h2>Seguridad y Acceso</h2>
                <p>Protege tu cuenta y gestiona tus credenciales de acceso.</p>
              </div>
              <span className={styles["card-icon"]} aria-hidden="true">
                <ShieldIcon width={22} height={22} />
              </span>
            </div>

            <div className={styles["security-row"]}>
              <div className={styles["security-info"]}>
                <span className={styles["security-icon"]} aria-hidden="true">
                  <KeyIcon width={20} height={20} />
                </span>
                <div>
                  <p className={styles["security-title"]}>
                    Contraseña de acceso
                  </p>
                  <p className={styles["security-text"]}>
                    Mínimo 8 caracteres, con al menos una letra y un número.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                aria-expanded={passwordOpen}
                aria-controls="password-form"
                onClick={() => setPasswordOpen((open) => !open)}
              >
                {passwordOpen ? "Ocultar formulario" : "Cambiar contraseña"}
              </Button>
            </div>

            <form
              id="password-form"
              className={styles.form}
              hidden={!passwordOpen}
              noValidate
              aria-busy={changing}
              onSubmit={handlePasswordSubmit}
            >
              {passwordSuccess ? (
                <Alert variant="success" role="status">
                  {passwordSuccess}
                </Alert>
              ) : null}
              {passwordError ? (
                <Alert variant="danger" role="alert">
                  {passwordError}
                </Alert>
              ) : null}

              <FormField
                label="Contraseña actual"
                error={passwordErrors.current_password}
              >
                {(field) => (
                  <Input
                    {...field}
                    name="current_password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                )}
              </FormField>

              <FormField
                label="Nueva contraseña"
                hint="Mínimo 8 caracteres, con al menos una letra y un número."
                error={passwordErrors.new_password}
              >
                {(field) => (
                  <Input
                    {...field}
                    name="new_password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                )}
              </FormField>

              <FormField
                label="Repite la nueva contraseña"
                error={passwordErrors.confirm}
              >
                {(field) => (
                  <Input
                    {...field}
                    name="confirm_password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                )}
              </FormField>

              <div className={styles["form-actions"]}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setPasswordOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" className={styles["btn-primary"]} disabled={changing}>
                  {changing ? "Cambiando…" : "Actualizar contraseña"}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className={`${styles.column} ${styles["column-side"]}`}>
          <Card className={styles.card}>
            <div className={styles.summary}>
              <Avatar
                name={fullName}
                size="lg"
                className={styles["summary-avatar"]}
              />
              <h2 className={styles["summary-name"]}>
                {fullName || "Sin nombre"}
              </h2>
              <span className={styles["role-pill"]}>
                {getRoleLabel(user?.role) ?? "Sin rol asignado"}
              </span>
              <Button
                type="button"
                variant="secondary"
                fullWidth
                className={styles["summary-action"]}
                onClick={() =>
                  showToast({
                    message:
                      "La subida de fotografías aún no está disponible en Domu.",
                    type: "info",
                  })
                }
              >
                Cambiar fotografía
              </Button>
            </div>
          </Card>

          <Card className={styles.card}>
            <div className={styles["card-head"]}>
              <div className={styles["card-head-text"]}>
                <h2>Vivienda Vinculada</h2>
              </div>
              <span className={styles["card-icon"]} aria-hidden="true">
                <HomeIcon width={20} height={20} />
              </span>
            </div>

            {!communityId ? (
              <p className={styles.muted}>
                Sin comunidad asignada. Pide una invitación al presidente para
                estar vinculado.
              </p>
            ) : (
              <AsyncState
                loading={communityStatus === "loading"}
                error={communityStatus === "error" ? communityError : null}
                data={community}
                onRetry={() => loadCommunity(communityId).catch(() => {})}
              >
                {(value) => (
                  <dl className={styles["info-list"]}>
                    <div className={styles["info-row"]}>
                      <dt>Comunidad</dt>
                      <dd>{value.name}</dd>
                    </div>
                    <div className={styles["info-row"]}>
                      <dt>Unidad</dt>
                      <dd>{user?.housing || "—"}</dd>
                    </div>
                    <div className={styles["info-row"]}>
                      <dt>Dirección</dt>
                      <dd>{value.address || "—"}</dd>
                    </div>
                    <div className={styles["info-row"]}>
                      <dt>Localidad</dt>
                      <dd>
                        {[value.city, value.postal_code]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </dd>
                    </div>
                    <div className={styles["info-row"]}>
                      <dt>Rol</dt>
                      <dd>{getRoleLabel(user?.role) ?? "—"}</dd>
                    </div>
                    <div className={styles["info-row"]}>
                      <dt>Identificador</dt>
                      <dd>{user?.id_user ? `#${user.id_user}` : "—"}</dd>
                    </div>
                  </dl>
                )}
              </AsyncState>
            )}
          </Card>
        </div>
      </div>

      {/* Listado y gestión de miembros: sección propia con su
          paginación en la URL y las acciones de la presidencia. */}
      <MembersSection />
    </section>
  );
}

/* ============================================================
   Funciones internas de gestión de miembros
   ============================================================ */

/**
 * Celda de vivienda con edición en línea (solo presidencia).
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
      <Button variant="primary" className={styles["btn-primary"]} onClick={save} disabled={saving}>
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
 * Diálogo "Vincular miembro" (`POST /communities/:id/members`,
 * solo `PRESIDENT`).
 *
 * @param {Object} props
 * @param {boolean} props.open - ¿Diálogo visible?
 * @param {number|string} props.communityId - Comunidad activa.
 * @param {() => void} props.onClose - Cierra el diálogo.
 * @param {() => void} props.onAdded - Alta completada (cerrar + recargar).
 * @returns {JSX.Element|null} Diálogo o `null` cerrado.
 */
function AddMemberModal({ open, communityId, onClose, onAdded }) {
  const showToast = useUiStore((state) => state.showToast);
  const [idUser, setIdUser] = useState("");
  const [housing, setHousing] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function resetForm() {
    setIdUser("");
    setHousing("");
    setErrors({});
    setFormError(null);
  }

  function handleClose() {
    if (submitting) return;
    resetForm();
    onClose();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const clientErrors = validateMemberLink({ id_user: idUser, housing });
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      await addMember(communityId, {
        id_user: Number(idUser),
        housing: housing.trim() || null,
      });
      showToast({ message: "Miembro vinculado a la comunidad", type: "success" });
      resetForm();
      onAdded();
    } catch (error) {
      if (isApiError(error)) {
        const details = error.details;
        const serverErrors = Array.isArray(details?.errors)
          ? details.errors.join(" ")
          : null;
        setFormError(serverErrors ?? error.message);
      } else {
        setFormError("No se pudo vincular al miembro.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Vincular miembro"
      closeLabel="Cerrar diálogo"
    >
      <form
        className={styles["modal-form"]}
        noValidate
        aria-busy={submitting}
        onSubmit={handleSubmit}
      >
        {formError ? (
          <Alert variant="danger" role="alert">
            {formError}
          </Alert>
        ) : null}

        <FormField
          label="Identificador de usuario"
          required
          hint="Número de cuenta del usuario a vincular."
          error={errors.id_user}
        >
          {(field) => (
            <Input
              {...field}
              name="id_user"
              inputMode="numeric"
              autoComplete="off"
              value={idUser}
              onChange={(event) => setIdUser(event.target.value)}
            />
          )}
        </FormField>

        <FormField
          label="Vivienda"
          hint="Opcional. Si se omite, se conserva la vivienda actual del usuario."
          error={errors.housing}
        >
          {(field) => (
            <Input
              {...field}
              name="housing"
              autoComplete="off"
              value={housing}
              onChange={(event) => setHousing(event.target.value)}
            />
          )}
        </FormField>

        <div className={styles.actions}>
          <Button variant="ghost" onClick={handleClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? "Vinculando…" : "Vincular"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const DEFAULT_LIMIT = 20;

/**
 * Sección "Miembros" del perfil (`GET /communities/:id/members`).
 *
 * @returns {JSX.Element|null} Sección de miembros o `null`.
 */
function MembersSection() {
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
        <span className={styles["role-pill"]}>
          {getRoleLabel(row.role)}
        </span>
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
            <Button variant="primary" className={styles["btn-primary"]} onClick={() => setAddOpen(true)}>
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
