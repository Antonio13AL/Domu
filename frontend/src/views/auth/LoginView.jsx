import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Button from "../../components/ui/Button.jsx";
import Input from "../../components/ui/Input.jsx";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.jsx";
import { resolveHomePath } from "../../utils/permissions.js";
import { sanitizeInternalPath } from "../../utils/validators.js";
// Los componentes del kit se importan ANTES de los estilos de la vista
// para que `LoginView.module.css` se emita después y gane los conflictos
// (p. ej. el radio del campo): el aspecto queda idéntico al anterior.
import styles from "./LoginView.module.css";

import VisibilityIcon from "../../assets/visibility.svg?react";
import VisibilityOffIcon from "../../assets/visibility_off.svg?react";

/**
 * Vista de acceso (`/login`).
 *
 * Columna izquierda de la tarjeta de `AuthLayout`: etiqueta de marca, título,
 * subtítulo y formulario de correo + contraseña que delega en
 * `authStore.login` (`POST /auth/login`). El error normalizado de la API se
 * muestra en un bloque `role="alert"` vinculado a los campos con
 * `aria-describedby`. Tras el éxito vuelve a la ruta original
 * (`location.state.from`, sanitizada) o a la del rol si no la hay.
 *
 * @returns {JSX.Element} Formulario de inicio de sesión.
 */
export default function LoginView() {
  useDocumentTitle("Iniciar sesión");

  const { login, status, error, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const isLoading = status === "loading";
  const showError = status === "error" && Boolean(error);
  const message = showError ? error : null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (isLoading) return;

    try {
      await login({ email: email.trim(), password });
      // Vuelve al origen si lo había; si no, entra por el destino del rol.
      const requested = location.state?.from;
      const target = requested
        ? sanitizeInternalPath(requested)
        : resolveHomePath(role);
      navigate(target, { replace: true });
    } catch {
      // El store ya publica el mensaje en `error` y lo pinta el bloque `role="alert"`.
    }
  }

  return (
    <div className={styles["login-view"]}>
      <p className={styles.badge}>Portal del propietario</p>

      <h1 className={styles.title}>Bienvenido de nuevo</h1>
      <p className={styles.subtitle}>
        Accede a la gestión en tiempo real de tu comunidad.
      </p>

      <form
        className={styles.form}
        aria-busy={isLoading}
        onSubmit={handleSubmit}
      >
        <div className={styles.field}>
          <label className={styles.label} htmlFor="login-email">
            Correo electrónico
          </label>
          <Input
            className={styles.input}
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            placeholder="nombre@ejemplo.com"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={showError ? "true" : undefined}
            aria-describedby={showError ? "login-error" : undefined}
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="login-password">
            Contraseña
          </label>
          <div className={styles["password-field"]}>
            <Input
              className={styles.input}
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={showError ? "true" : undefined}
              aria-describedby={showError ? "login-error" : undefined}
            />
            <Button
              variant="ghost"
              className={styles["password-toggle"]}
              aria-controls="login-password"
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <VisibilityIcon /> : <VisibilityOffIcon />}
            </Button>
          </div>
        </div>

        {message ? (
          <p className={styles.error} id="login-error" role="alert">
            {message}
          </p>
        ) : null}

        <Button className={styles.submit} type="submit" disabled={isLoading}>
          <span>{isLoading ? "Accediendo…" : "Iniciar sesión"}</span>
          <span className={styles.submit__arrow} aria-hidden="true">
            →
          </span>
        </Button>
      </form>

      {/* Enlace recíproco al alta. */}
      <p className={styles["signup-note"]}>
        ¿Aún no tienes cuenta?{" "}
        <Link className={styles["signup-link"]} to="/register">
          Regístrate
        </Link>
      </p>
    </div>
  );
}
