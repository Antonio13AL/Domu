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
  it('sin sesión, la ruta raíz redirige a /login', async () => {
    renderAt('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
  });

  it('sin sesión, /403 redirige a /login conservando el destino original en `from`', async () => {
    renderAt('/403');

    await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' });
    expect(window.location.pathname).toBe('/login');
    expect(window.history.state?.usr?.from).toBe('/403');
  });

  it('con sesión, la ruta raíz renderiza el Dashboard', async () => {
    setSession(AUTHENTICATED);
    renderAt('/');

    const main = await screen.findByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
  });
});

describe('GuestRoute', () => {
  it('sin sesión permite ver /login', async () => {
    renderAt('/login');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
  });

  it('con sesión redirige /login a /', async () => {
    setSession(AUTHENTICATED);
    renderAt('/login');

    const main = await screen.findByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(window.location.pathname).toBe('/');
  });
});

describe('sanitizeInternalPath', () => {
  it('conserva rutas internas con query', () => {
    expect(sanitizeInternalPath('/issues?estado=PENDING')).toBe('/issues?estado=PENDING');
    expect(sanitizeInternalPath('/meetings/12/votes/3')).toBe('/meetings/12/votes/3');
  });

  it('descarta destinos externos o malformados', () => {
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
