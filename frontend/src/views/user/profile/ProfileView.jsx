import { useState } from "react";
import { updateMe } from "../../../api/authApi.js";
import { isApiError } from "../../../api/client.js";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import Card from "../../../components/ui/Card.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useAuthStore } from "../../../stores/authStore.js";
import { getRoleLabel } from "../../../utils/formatters.js";
import { validateProfileUpdate } from "../../../utils/validators.js";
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
 * Campos editables: nombre, apellidos, correo y teléfono (la lista
 * blanca del backend es exactamente esa). Rol y vivienda son de
 * solo lectura: los gestiona la comunidad, no este endpoint.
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
        <Card title="Datos personales" titleAs="h2">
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

        <Card title="Información de la cuenta" titleAs="h2">
          <dl className={styles.account}>
            <div className={styles["account-row"]}>
              <dt>Rol</dt>
              <dd>{getRoleLabel(user?.role) ?? "—"}</dd>
            </div>
            <div className={styles["account-row"]}>
              <dt>Vivienda</dt>
              <dd>{user?.housing || "Sin vivienda asignada"}</dd>
            </div>
            <div className={styles["account-row"]}>
              <dt>Identificador</dt>
              <dd>{user?.id_user ? `#${user.id_user}` : "—"}</dd>
            </div>
          </dl>
          <p className={styles.note}>
            El rol y la vivienda los gestiona tu comunidad; contacta con la
            presidencia para cambiarlos.
          </p>
        </Card>
      </div>
    </section>
  );
}
