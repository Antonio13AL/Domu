import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.jsx';
import { resolveHomePath } from '../../utils/permissions.js';
import { sanitizeInternalPath } from '../../utils/validators.js';
import styles from './LoginView.module.css';

/**
 * Vista de acceso.
 *
 * Formulario de correo + contraseña que delega en authStore.login
 * (POST /auth/login); el error normalizado de la API se muestra en un
 * bloque role="alert" vinculado a los campos con aria-describedby.
 * Tras el éxito vuelve a la ruta original (location.state.from, sanitizada)
 * o a `/` si no la hay.
 *
 * El cromado (fondo neutro, tarjeta centrada y marca) lo aportará
 * AuthLayout; aquí solo vive el contenido del formulario.
 *
 * @returns {JSX.Element} Formulario de inicio de sesión.
 */
export default function LoginView() {
  useDocumentTitle('Iniciar sesión');

  const { login, status, error, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const isLoading = status === 'loading';
  const showError = status === 'error' && Boolean(error);
  const message = showError ? error : null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (isLoading) return;

    try {
      await login({ email: email.trim(), password });
      // Vuelve al origen si lo había; si no, entra por el destino del rol.
      const requested = location.state?.from;
      const target = requested ? sanitizeInternalPath(requested) : resolveHomePath(role);
      navigate(target, { replace: true });
    } catch {
      // El store ya publica el mensaje en error y lo pinta el bloque role="alert".
    }
  }

  return (
    <section className={styles['login-view']} aria-labelledby="login-title">
      <div className={styles.card}>
        <p className={styles.brand}>Domu</p>
        <h1 id="login-title" className={styles.title}>
          Iniciar sesión
        </h1>
        <p className={styles.subtitle}>Accede con tu correo y contraseña.</p>

        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="login-email">
              Correo electrónico
            </label>
            <input
              className={styles.input}
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={showError ? 'true' : undefined}
              aria-describedby={showError ? 'login-error' : undefined}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="login-password">
              Contraseña
            </label>
            <input
              className={styles.input}
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={showError ? 'true' : undefined}
              aria-describedby={showError ? 'login-error' : undefined}
            />
          </div>

          {message ? (
            <p className={styles.error} id="login-error" role="alert">
              {message}
            </p>
          ) : null}

          <button className={styles.submit} type="submit" disabled={isLoading}>
            {isLoading ? 'Accediendo…' : 'Entrar'}
          </button>
        </form>
      </div>
    </section>
  );
}
