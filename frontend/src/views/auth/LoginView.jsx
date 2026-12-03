import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.jsx";
import { resolveHomePath } from "../../utils/permissions.js";
import { sanitizeInternalPath } from "../../utils/validators.js";
import styles from "./LoginView.module.css";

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
          <input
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
            <input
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
            <button
              className={styles["password-toggle"]}
              type="button"
              aria-controls="login-password"
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M15.19,14.69q1.31-1.31 1.31-3.19T15.19,8.31T12,7T8.81,8.31T7.5,11.5t1.31,3.19T12,16t3.19-1.31Zm-5.1-1.28Q9.3,12.63 9.3,11.5t0.79-1.91T12,8.8t1.91,0.79q0.79,0.79 0.79,1.91t-0.79,1.91T12,14.2t-1.91-0.79ZM5.35,16.96Q2.35,14.93 1,11.5Q2.35,8.07 5.35,6.04T12,4t6.65,2.04T23,11.5q-1.35,3.42-4.35,5.46T12,19T5.35,16.96ZM12,11.5Zm5.19,4.01q2.36-1.49 3.61-4.01q-1.25-2.53-3.61-4.01T12,6Q9.18,6 6.81,7.49T3.2,11.5q1.25,2.52 3.61,4.01T12,17t5.19-1.49Z" />
                </svg>
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M16.1,13.3l-1.45-1.45q0.22-1.18-0.67-2.2q-0.9-1.02-2.33-0.8L10.2,7.4q0.42-0.2 0.86-0.3T12,7q1.88,0 3.19,1.31T16.5,11.5q0,0.5-0.1,0.94T16.1,13.3Zm3.2,3.15l-1.45-1.4q0.95-0.72 1.69-1.59T20.8,11.5q-1.25-2.53-3.59-4.01T12,6q-0.72,0-1.42,0.1T9.2,6.4L7.65,4.85q1.03-0.43 2.1-0.64T12,4q3.78,0 6.73,2.09T23,11.5q-0.57,1.47-1.51,2.74T19.3,16.45Zm0.5,6.15l-4.2-4.15q-0.88,0.28-1.76,0.41T12,19q-3.78,0-6.73-2.09T1,11.5q0.53-1.33 1.33-2.46T4.15,7L1.4,4.2L2.8,2.8L21.2,21.2l-1.4,1.4ZM5.55,8.4Q4.83,9.05 4.23,9.82T3.2,11.5q1.25,2.52 3.59,4.01T12,17q0.5,0 0.98-0.06t0.97-0.14l-0.9-0.95q-0.28,0.07-0.53,0.11T12,16q-1.88,0-3.19-1.31T7.5,11.5q0-0.28 0.04-0.53t0.11-0.53L5.55,8.4Zm7.98,2.33ZM9.75,12.6Z" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {message ? (
          <p className={styles.error} id="login-error" role="alert">
            {message}
          </p>
        ) : null}

        <button className={styles.submit} type="submit" disabled={isLoading}>
          <span>{isLoading ? "Accediendo…" : "Iniciar sesión"}</span>
          <span className={styles.submit__arrow} aria-hidden="true">
            →
          </span>
        </button>
      </form>
    </div>
  );
}
