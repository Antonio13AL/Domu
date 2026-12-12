import { useEffect, useState } from "react";
import { changePassword, updateMe } from "../../../api/authApi.js";
import { isApiError } from "../../../api/client.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import Card from "../../../components/ui/Card.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useAuthStore } from "../../../stores/authStore.js";
import {
  selectCommunity,
  selectCommunityStatus,
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { getRoleLabel } from "../../../utils/formatters.js";
import {
  validatePasswordChange,
  validateProfileUpdate,
} from "../../../utils/validators.js";
import MembersSection from "./MembersSection.jsx";
import styles from "./ProfileView.module.css";

/**
 * Perfil de usuario (`/profile`).
 *
 * Edición de datos personales (`PATCH /auth/me`) con validación en
 * cliente espejo de `UserModel.validateProfileUpdate` y manejo de los
 * errores del contrato: los `400` con `details.errors` se muestran en
 * el bloque `role="alert"`, el `409` de correo en uso se asocia al
 * campo del correo (única fuente de conflicto del endpoint) y el
 * éxito refresca la sesión con `authStore.setUser` para que el
 * `Topbar` refleje los cambios sin recargar.
 *
 * La sección «Cambiar contraseña» (`PATCH /auth/me/password`) sigue
 * el mismo patrón con su propio estado: validación espejo de
 * `UserModel.validatePasswordChange` (más la confirmación, que es
 * solo cliente porque el contrato es `additionalProperties: false`),
 * cuerpo exacto `{current_password, new_password}`, errores por
 * campo cuando el backend nombra `details.field` y confirmación en
 * `role="status"` con el mensaje del servidor.
 *
 * Campos editables: nombre, apellidos, correo y teléfono (la lista
 * blanca del backend es exactamente esa). Rol y vivienda son de
 * solo lectura: los gestiona la comunidad, no este endpoint.
 *
 * La información de comunidad (`GET /communities/:id`) sale del
 * `communityStore` (compartido con el `Dashboard`, que ya lo
 * precarga) y el listado de miembros con su gestión (`alta`, `baja`
 * y edición de vivienda para la presidencia) vive en
 * `MembersSection`, con paginación en la URL (`page`/`limit`), el
 * mismo patrón que el resto de listas del proyecto.
 *
 * @returns {JSX.Element} Perfil con un único `h1`.
 */
export default function ProfileView() {
  useDocumentTitle("Mi perfil");

  const { user } = useAuth();
  const setUser = useAuthStore((state) => state.setUser);

  const [name, setName] = useState(user?.name ?? "");
  const [surname, setSurname] = useState(user?.surname ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Estado independiente de la sección de contraseña: un envío no
  // debe pisar el feedback del otro formulario.
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordError, setPasswordError] = useState(null);
  const [passwordSuccess, setPasswordSuccess] = useState(null);
  const [changing, setChanging] = useState(false);

  // Comunidad: detalle desde el store (compartido con el Dashboard).
  // El listado de miembros vive en `MembersSection`.
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const community = useCommunityStore(selectCommunity);
  const communityStatus = useCommunityStore(selectCommunityStatus);
  const communityError = useCommunityStore((state) => state.error);
  const loadCommunity = useCommunityStore((state) => state.loadCommunity);

  // Detalle de comunidad solo en `idle`: si el Dashboard ya lo cargó
  // (o está en vuelo) no se duplica la petición.
  useEffect(() => {
    if (!communityId || communityStatus !== "idle") return;
    loadCommunity(communityId).catch(() => {
      // El error queda en el store; lo pinta `AsyncState` con reintento.
    });
  }, [communityId, communityStatus, loadCommunity]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const clientErrors = validateProfileUpdate({ name, surname, email, phone });
    setErrors(clientErrors);
    setFormError(null);
    setSuccess(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      const profile = await updateMe({
        name: name.trim(),
        surname: surname.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
      // La respuesta trae el perfil completo: se refresca la sesión
      // (Topbar, persistencia) sin una segunda llamada.
      setUser(profile.user);
      setErrors({});
      setSuccess("Datos actualizados correctamente.");
    } catch (error) {
      if (isApiError(error)) {
        const details = error.details;
        const serverErrors = Array.isArray(details?.errors)
          ? details.errors.join(" ")
          : null;
        setFormError(serverErrors ?? error.message);
        // El `409` solo puede venir del correo en uso: se asocia al
        // campo para que el usuario sepa qué corregir.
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
        // El backend nombra el campo en los 400 concretos (contraseña
        // actual incorrecta o nueva igual a la actual).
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

  return (
    <section className={styles.view} aria-labelledby="profile-title">
      <header className={styles.header}>
        <p className={styles.eyebrow}>Cuenta</p>
        <h1 id="profile-title" className={styles.title}>
          Mi perfil
        </h1>
        <p className={styles.lead}>
          Edita tus datos personales: se guardarán en tu cuenta y quedarán
          visibles para tu comunidad.
        </p>
      </header>

      <div className={styles.grid}>
        <Card
          title="Datos personales"
          titleAs="h2"
          className={styles["card-profile"]}
        >
          <form
            className={styles.form}
            noValidate
            aria-busy={submitting}
            onSubmit={handleSubmit}
          >
            {success ? (
              <Alert variant="success" role="status">
                {success}
              </Alert>
            ) : null}
            {formError ? (
              <Alert variant="danger" role="alert">
                {formError}
              </Alert>
            ) : null}

            <div className={styles.row}>
              <FormField label="Nombre" required error={errors.name}>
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

              <FormField label="Apellidos" required error={errors.surname}>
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
            </div>

            <FormField label="Correo electrónico" required error={errors.email}>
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

            <FormField
              label="Teléfono"
              hint="Opcional. Formato: +34 600 000 000."
              error={errors.phone}
            >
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

            <div className={styles.actions}>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          </form>
        </Card>

        <Card
          title="Cambiar contraseña"
          titleAs="h2"
          className={styles["card-password"]}
        >
          <form
            className={styles.form}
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
              required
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
              required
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
              required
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

            <div className={styles.actions}>
              <Button type="submit" variant="primary" disabled={changing}>
                {changing ? "Cambiando…" : "Cambiar contraseña"}
              </Button>
            </div>
          </form>
        </Card>

        <Card
          title="Información de la cuenta"
          titleAs="h2"
          className={styles["card-account"]}
        >
          <dl className={styles["info-list"]}>
            <div className={styles["info-row"]}>
              <dt>Rol</dt>
              <dd>{getRoleLabel(user?.role) ?? "—"}</dd>
            </div>
            <div className={styles["info-row"]}>
              <dt>Vivienda</dt>
              <dd>{user?.housing || "Sin vivienda asignada"}</dd>
            </div>
            <div className={styles["info-row"]}>
              <dt>Identificador</dt>
              <dd>{user?.id_user ? `#${user.id_user}` : "—"}</dd>
            </div>
          </dl>
          <p className={styles.note}>
            El rol y la vivienda los gestiona tu comunidad; contacta con la
            presidencia para cambiarlos.
          </p>
        </Card>

        <Card
          title="Tu comunidad"
          titleAs="h2"
          className={styles["card-community"]}
        >
          {!communityId ? (
            <EmptyState title="Sin comunidad asignada">
              Tu cuenta no tiene una comunidad activa. Pide una invitación al
              presidente para estar vinculado.
            </EmptyState>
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
                    <dt>Nombre</dt>
                    <dd>{value.name}</dd>
                  </div>
                  <div className={styles["info-row"]}>
                    <dt>Dirección</dt>
                    <dd>{value.address}</dd>
                  </div>
                  <div className={styles["info-row"]}>
                    <dt>Ciudad</dt>
                    <dd>{value.city}</dd>
                  </div>
                  <div className={styles["info-row"]}>
                    <dt>Código postal</dt>
                    <dd>{value.postal_code}</dd>
                  </div>
                  {value.unit_count != null ? (
                    <div className={styles["info-row"]}>
                      <dt>Viviendas</dt>
                      <dd>{value.unit_count}</dd>
                    </div>
                  ) : null}
                </dl>
              )}
            </AsyncState>
          )}
        </Card>
      </div>

      {/* Listado y gestión de miembros: sección propia con su
          paginación en la URL y las acciones de la presidencia. */}
      <MembersSection />
    </section>
  );
}
