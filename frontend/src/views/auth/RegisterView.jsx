import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isApiError } from "../../api/client.js";
import Alert from "../../components/ui/Alert.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import FormField from "../../components/ui/FormField.jsx";
import Input from "../../components/ui/Input.jsx";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.jsx";
import { validateRegisterForm } from "../../utils/validators.js";

import ShieldIcon from "../../assets/shield.svg?react";
import VisibilityIcon from "../../assets/visibility.svg?react";
import VisibilityOffIcon from "../../assets/visibility_off.svg?react";
import styles from "./RegisterView.module.css";

/**
 * Campos que el backend puede nombrar en `details.errors` del `400`,
 * en orden de coincisión («código de invitación» va primero para no
 * pisar a ningún otro).
 * @type {Array<[string, string]>}
 */
const SERVER_ERROR_FIELDS = [
  ["código de invitación", "inviteCode"],
  ["apellidos", "surname"],
  ["nombre", "name"],
  ["correo", "email"],
  ["contraseña", "password"],
  ["teléfono", "phone"],
];

/**
 * Devuelve el campo del formulario que nombra un mensaje del backend.
 *
 * @param {string} text - Mensaje de `details.errors`.
 * @returns {string|null} Clave del campo o `null` si no lo nombra.
 */
function matchErrorField(text) {
  const lower = String(text).toLowerCase();
  const hit = SERVER_ERROR_FIELDS.find(([keyword]) => lower.includes(keyword));
  return hit ? hit[1] : null;
}

/**
 * Vista de alta de usuario (`/register`).
 *
 * Columna izquierda de la tarjeta de `AuthLayout` con el flujo del mockup
 * `examples/registro.html` adaptado al contrato real `RegisterRequest`
 * (`additionalProperties: false`): código de invitación opcional y
 * destacado, `name` + `surname`, correo, teléfono opcional, contraseña con
 * confirmación y aceptación de términos. Sin `unit` ni `profile` del
 * mockup: no existen en el contrato y enviarlos sería `400`.
 *
 * Adaptaciones documentadas:
 * - «Nombre completo» del mockup → **dos campos** `Nombre` y `Apellidos`
 *   (el contrato exige las claves `name` y `surname`; no se divide ninguna
 *   cadena en cliente).
 * - Enlaces legales sin página propia: en lugar de `href="#"` son
 *   `<button type="button">` con `aria-expanded` que despliegan
 *   una nota honesta sobre la indisponibilidad del documento.
 *
 * Envío: `noValidate` + `validateRegisterForm` y cero peticiones
 * si hay errores. Con el formulario válido, `authStore.register` hace el
 * alta; el `ApiError` se pinta en la vista —`VALIDATION_ERROR` reparte
 * `details.errors` entre el campo que nombra y el bloque global,
 * `CONFLICT` -> "Ya existe una cuenta con este correo" (salvo aforo) y
 * `RATE_LIMITED` -> aviso de reintentos—. Tras el `201` navega a `/` con
 * `replace` (`RoleRedirect` resuelve el panel del rol): la sesión ya está
 * activa y persistida, y volver atrás no reabre el alta.
 *
 * @returns {JSX.Element} Formulario de registro.
 */
export default function RegisterView() {
  useDocumentTitle("Crear cuenta");

  const { status, register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    inviteCode: "",
    name: "",
    surname: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [terms, setTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [legalDoc, setLegalDoc] = useState(null);

  const isSubmitting = status === "loading";

  const legalNotes = {
    privacy:
      "Este documento aún no está publicado en Domu. Puedes solicitarlo a la administración de tu finca.",
    usage:
      "Este reglamento aún no está publicado en Domu. Puedes solicitarlo a la administración de tu finca.",
  };

  /**
   * Actualiza un campo, limpia su error al editar y, si se indican,
   * también los errores dependientes.
   *
   * @param {string} key - Clave del campo en `form`.
   * @param {string} value - Valor nuevo.
   * @param {string[]} [clearKeys] - Errores adicionales a limpiar.
   */
  function setField(key, value, clearKeys = []) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setFieldErrors((previous) => {
      const keys = [key, ...clearKeys];
      if (!keys.some((candidate) => previous[candidate])) return previous;
      const next = { ...previous };
      for (const candidate of keys) delete next[candidate];
      return next;
    });
  }

  /**
   * Pinta un error del alta: mensaje global y, si `details.errors`
   * nombra un campo, también el error de ese campo.
   *
   * @param {unknown} apiError - Error relanzado por `authStore.register`.
   */
  function paintRegisterError(apiError) {
    if (!isApiError(apiError)) {
      setSubmitError("No se pudo crear la cuenta. Inténtalo de nuevo.");
      return;
    }
    const { code, message, details } = apiError;
    if (code === "VALIDATION_ERROR" && Array.isArray(details?.errors)) {
      const matched = {};
      const unmatched = [];
      for (const text of details.errors) {
        const field = matchErrorField(text);
        if (field) matched[field] = text;
        else unmatched.push(text);
      }
      setFieldErrors((previous) => ({ ...previous, ...matched }));
      setSubmitError(unmatched.length > 0 ? unmatched.join(" ") : null);
      return;
    }
    if (code === "CONFLICT") {
      // El alta devuelve además `409` por aforo máximo (con mensaje
      // propio); el resto de conflictos del registro es el correo.
      setSubmitError(
        message.includes("aforo")
          ? message
          : "Ya existe una cuenta con este correo.",
      );
      return;
    }
    if (code === "RATE_LIMITED") {
      setSubmitError("Demasiados intentos. Inténtalo de nuevo más tarde.");
      return;
    }
    setSubmitError(message);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const errors = validateRegisterForm({ ...form, terms });
    setFieldErrors(errors);
    setSubmitError(null);
    // Cero peticiones si hay errores en cliente.
    if (Object.keys(errors).length > 0) return;

    try {
      await register({
        name: form.name.trim(),
        surname: form.surname.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || null,
        invite_code: form.inviteCode.trim() || null,
      });
      // Éxito: sesión activa y persistida; `RoleRedirect` resuelve el
      // panel del rol en `/`. `replace` evita que «atrás» reabra el alta.
      navigate("/", { replace: true });
    } catch (apiError) {
      paintRegisterError(apiError);
    }
  }

  /**
   * Alterna la nota legal desplegada bajo los términos.
   *
   * @param {'privacy'|'usage'} doc - Documento pulsado.
   */
  function toggleLegal(doc) {
    setLegalDoc((current) => (current === doc ? null : doc));
  }

  return (
    <div className={styles["register-view"]}>
      <p className={styles.badge}>Alta de Propietario</p>

      <h1 className={styles.title}>Activa tu acceso residencial</h1>
      <p className={styles.subtitle}>
        Introduce el código de invitación facilitado por tu administración de
        fincas.
      </p>

      <form
        className={styles.form}
        aria-busy={isSubmitting}
        noValidate
        onSubmit={handleSubmit}
      >
        <div className={styles.invite}>
          <FormField
            error={fieldErrors.inviteCode}
            label={
              <>
                Código de Invitación de la Finca
                <span className={styles.chip}>
                  <ShieldIcon />
                  Finca verificable
                </span>
              </>
            }
          >
            {(field) => (
              <Input
                {...field}
                name="invite_code"
                value={form.inviteCode}
                onChange={(event) => setField("inviteCode", event.target.value)}
                placeholder="Ej. ACAC-2024-8821"
                autoComplete="off"
              />
            )}
          </FormField>
        </div>

        {/* Rejilla2 columnas que pasa a1 en móvil (≤639 px). */}
        <div className={styles.grid}>
          <FormField error={fieldErrors.name} label="Nombre" required>
            {(field) => (
              <Input
                {...field}
                name="name"
                value={form.name}
                onChange={(event) => setField("name", event.target.value)}
                placeholder="Carlos"
                autoComplete="given-name"
              />
            )}
          </FormField>

          <FormField error={fieldErrors.surname} label="Apellidos" required>
            {(field) => (
              <Input
                {...field}
                name="surname"
                value={form.surname}
                onChange={(event) => setField("surname", event.target.value)}
                placeholder="Mendoza Ruiz"
                autoComplete="family-name"
              />
            )}
          </FormField>

          <FormField error={fieldErrors.email} label="Correo electrónico" required>
            {(field) => (
              <Input
                {...field}
                type="email"
                name="email"
                value={form.email}
                onChange={(event) => setField("email", event.target.value)}
                placeholder="carlos.mendoza@ejemplo.es"
                autoComplete="email"
                inputMode="email"
              />
            )}
          </FormField>

          <FormField error={fieldErrors.phone} label="Teléfono móvil">
            {(field) => (
              <Input
                {...field}
                type="tel"
                name="phone"
                value={form.phone}
                onChange={(event) => setField("phone", event.target.value)}
                placeholder="+34 612 345 678"
                autoComplete="tel"
                inputMode="tel"
              />
            )}
          </FormField>

          <FormField error={fieldErrors.password} label="Contraseña" required>
            {(field) => (
              <div className={styles["password-field"]}>
                <Input
                  {...field}
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={form.password}
                  onChange={(event) =>
                    // La confirmación depende de la contraseña: si había
                    // "no coinciden", se limpia también al editarla.
                    setField("password", event.target.value, [
                      "confirmPassword",
                    ])
                  }
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className={styles["password-toggle"]}
                  aria-controls={field.id}
                  aria-label={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <VisibilityIcon /> : <VisibilityOffIcon />}
                </button>
              </div>
            )}
          </FormField>

          <FormField
            error={fieldErrors.confirmPassword}
            label="Confirmar contraseña"
            required
          >
            {(field) => (
              <div className={styles["password-field"]}>
                <Input
                  {...field}
                  type={showConfirm ? "text" : "password"}
                  name="confirm_password"
                  value={form.confirmPassword}
                  onChange={(event) =>
                    setField("confirmPassword", event.target.value)
                  }
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className={styles["password-toggle"]}
                  aria-controls={field.id}
                  aria-label={
                    showConfirm ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  onClick={() => setShowConfirm((visible) => !visible)}
                >
                  {showConfirm ? <VisibilityIcon /> : <VisibilityOffIcon />}
                </button>
              </div>
            )}
          </FormField>
        </div>

        {submitError ? <Alert variant="danger">{submitError}</Alert> : null}

        <div className={styles.terms}>
          <Checkbox
            id="register-terms"
            name="terms"
            checked={terms}
            onChange={(event) => {
              setTerms(event.target.checked);
              setFieldErrors((previous) => {
                if (!previous.terms) return previous;
                const next = { ...previous };
                delete next.terms;
                return next;
              });
            }}
            aria-invalid={fieldErrors.terms ? "true" : undefined}
            aria-describedby={fieldErrors.terms ? "register-terms-error" : undefined}
            label={
              <>
                Acepto la{" "}
                <button
                  type="button"
                  className={styles["legal-link"]}
                  aria-expanded={legalDoc === "privacy"}
                  aria-controls="register-legal-note"
                  onClick={() => toggleLegal("privacy")}
                >
                  Política de Privacidad
                </button>{" "}
                y el{" "}
                <button
                  type="button"
                  className={styles["legal-link"]}
                  aria-expanded={legalDoc === "usage"}
                  aria-controls="register-legal-note"
                  onClick={() => toggleLegal("usage")}
                >
                  Reglamento de Uso Digital
                </button>
              </>
            }
          />
          {fieldErrors.terms ? (
            <p id="register-terms-error" className={styles["terms-error"]}>
              {fieldErrors.terms}
            </p>
          ) : null}
          <p
            id="register-legal-note"
            className={styles["legal-note"]}
            hidden={!legalDoc}
          >
            {legalDoc === "usage" ? legalNotes.usage : legalNotes.privacy}
          </p>
        </div>

        <button
          className={styles.submit}
          type="submit"
          disabled={isSubmitting}
        >
          <span>{isSubmitting ? "Creando cuenta…" : "Crear Cuenta y Acceder"}</span>
          <span className={styles.submit__arrow} aria-hidden="true">
            →
          </span>
        </button>
      </form>

      <p className={styles.switch}>
        ¿Ya tienes cuenta?{" "}
        <Link className={styles.switch__link} to="/login">
          Iniciar Sesión
        </Link>
      </p>
    </div>
  );
}
