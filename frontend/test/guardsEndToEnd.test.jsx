import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import { server } from './server.js';
import { useAuthStore } from '../src/stores/authStore.js';

/**
 * Batería de  acceso al árbol real de rutas con las cuatro
 * situaciones exigidas — token ausente, token válido, rol incorrecto y
 * `from` externo — más un smoke de las vistas de error.
 *
 * A diferencia de `roles.test.jsx` (aislado con `MemoryRouter`), aquí todo
 * se ejecuta contra el `<App />` completo: guardas, layouts y `React.lazy`.
 */

const ANONYMOUS = { token: null, user: null, status: 'idle', error: null };

const NEIGHBOR = {
  token: 'token-de-prueba',
  user: { id_user: 1, name: 'Ana', surname: 'Prueba', email: 'ana@prueba.es', role: 'NEIGHBOR' },
  status: 'authenticated',
  error: null,
};

/** Cambia la sesión dentro de `act` para no generar avisos de React. */
function setSession(session) {
  act(() => {
    useAuthStore.setState({ ...ANONYMOUS, ...session });
  });
}

/**
 * Monta la aplicación en la ruta indicada, opcionalmente con un
 * `location.state` inicial (la clave `usr` es como React Router persiste
 * `state` en `history.state`).
 *
 * @param {string} path - Ruta a abrir.
 * @param {Object|null} [routerState] - Estado del router (`{ from }`).
 * @returns {import('@testing-library/react').RenderResult} Render.
 */
function renderAt(path, routerState = null) {
  window.history.pushState(routerState ? { usr: routerState } : {}, '', path);
  return render(<App />);
}

afterEach(() => {
  setSession(ANONYMOUS);
  localStorage.clear();
});

describe('Token ausente', () => {
  // Escenario 1 sin token, y el destino queda registrado para volver después.
  it('La raíz redirige a /login y guarda el destino interno en `from`', async () => {
    renderAt('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(window.history.state?.usr?.from).toBe('/');
  });
});

describe('Token válido', () => {
  // Escenario 2: sesión válida pinta el panel dentro del armazón.
  it('La raíz pinta el panel dentro de AppLayout', async () => {
    setSession(NEIGHBOR);
    renderAt('/');

    const main = await screen.findByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(await screen.findByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });
});

describe('Rol incorrecto', () => {
  // Escenario 3: rol fuera de la lista blanca -> 403 con el origen conservado.
  it('Con un rol fuera de la lista blanca cae en /403 conservando el origen', async () => {
    setSession({
      ...NEIGHBOR,
      user: { ...NEIGHBOR.user, role: 'MANAGER' },
    });
    renderAt('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/403');
    // El origen queda disponible para volver atrás desde la vista 403.
    expect(window.history.state?.usr?.from).toBe('/');
  });
});

describe('`from` externo', () => {
  // Escenario 4: un `from` manipulado no saca de la aplicación tras el login.
  it('Tras el login la navegación se queda dentro de la aplicación', async () => {
    server.use(
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json(
          { status: 'success', data: { token: 'nuevo-token', user: NEIGHBOR.user } },
          { status: 201 }
        )
      )
    );

    renderAt('/login', { from: 'https://evil.example/admin' });
    await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' });

    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'ana@prueba.es');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreta123');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    // `sanitizeInternalPath('https://evil.example/admin')` -> '/'
    expect(await screen.findByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(window.location.host).not.toContain('evil.example');
  });
});

describe('Smoke de vistas de error', () => {
  // Smoke: cada vista de error mantiene un único h1 (jerarquía correcta).
  it('/403 y el comodín resuelven con un único h1 cada una', async () => {
    setSession(NEIGHBOR);

    const forbidden = renderAt('/403');
    await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    forbidden.unmount();

    const notFound = renderAt('/direccion-que-no-existe');
    await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(window.location.pathname).toBe('/direccion-que-no-existe');
    notFound.unmount();
  });
});
