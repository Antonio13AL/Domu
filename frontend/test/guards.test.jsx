import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import { useAuthStore } from '../src/stores/authStore.js';
import { sanitizeInternalPath } from '../src/utils/validators.js';

/**
 * Guardas de ruta y validación del destino `from`.
 */

const ANONYMOUS = { token: null, user: null, status: 'idle', error: null };

const AUTHENTICATED = {
  token: 'token-de-prueba',
  user: { id_user: 1, name: 'Ana', surname: 'Prueba', email: 'ana@prueba.es', role: 'NEIGHBOR' },
  status: 'authenticated',
  error: null,
};

/** Monta la aplicación en la ruta indicada (el router lee el history de jsdom). */
function renderAt(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

/** Cambia la sesión dentro de `act` para no generar avisos de React. */
function setSession(session) {
  act(() => {
    useAuthStore.setState(session);
  });
}

afterEach(() => {
  setSession(ANONYMOUS);
  localStorage.clear();
});

describe('ProtectedRoute', () => {
  // Caso "token ausente": la raíz es privada y debe caer en /login.
  it('Sin sesión, la ruta raíz redirige a /login', async () => {
    renderAt('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
  });

  // from conserva también la ruta de error visitada, no solo la raíz.
  it('Sin sesión, /403 redirige a /login conservando el destino original en `from`', async () => {
    renderAt('/403');

    await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' });
    expect(window.location.pathname).toBe('/login');
    expect(window.history.state?.usr?.from).toBe('/403');
  });

  // Caso "token válido": se entra en el armazón autenticado con su main.
  it('Con sesión, la ruta raíz renderiza el Dashboard', async () => {
    setSession(AUTHENTICATED);
    renderAt('/');

    const main = await screen.findByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
  });
});

describe('GuestRoute', () => {
  // /login es pública: tener sesión no debe impedir verla.
  it('Sin sesión permite ver /login', async () => {
    renderAt('/login');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
  });

  // Con sesión, /login no tiene sentido y devuelve al destino del rol.
  it('Con sesión redirige /login a /', async () => {
    setSession(AUTHENTICATED);
    renderAt('/login');

    const main = await screen.findByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(window.location.pathname).toBe('/');
  });
});

describe('sanitizeInternalPath', () => {
  // La query string viaja dentro de `from` para no perder los filtros aplicados.
  it('Conserva rutas internas con query', () => {
    expect(sanitizeInternalPath('/issues?estado=PENDING')).toBe('/issues?estado=PENDING');
    expect(sanitizeInternalPath('/meetings/12/votes/3')).toBe('/meetings/12/votes/3');
  });

  // Seguridad: nunca se navega fuera del origen (//host, /\host, segmentos ..).
  it('Descarta destinos externos o malformados', () => {
    expect(sanitizeInternalPath('https://evil.example')).toBe('/');
    expect(sanitizeInternalPath('//evil.example')).toBe('/');
    expect(sanitizeInternalPath('/\\evil.example')).toBe('/');
    expect(sanitizeInternalPath('javascript:alert(1)')).toBe('/');
    expect(sanitizeInternalPath('/../../etc/passwd')).toBe('/');
    expect(sanitizeInternalPath('')).toBe('/');
    expect(sanitizeInternalPath(null)).toBe('/');
    expect(sanitizeInternalPath(undefined)).toBe('/');
  });
});
