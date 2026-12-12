import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { http } from 'msw';
import App from '../src/App.jsx';
import { useAuthStore } from '../src/stores/authStore.js';
import { envelope, server } from './server.js';

/**
 * Smoke del árbol de rutas: comprueba que `BrowserRouter`
 * resuelve cada dirección a su vista y que el comodín `*` muestra el 404.
 *
 * Las vistas se importan con `React.lazy`, así que las consultas esperan a
 * que `Suspense` resuelva el chunk `findBy*`.
 *
 * Los casos de guardas (token, rol, `from`) viven en `test/guards.test.jsx`.
 */

/** Fija una sesión de prueba para poder entrar en las rutas protegidas. */
function authenticate() {
  act(() => {
    useAuthStore.setState({
      token: 'token-de-prueba',
      user: {
        id_user: 1,
        name: 'Ana',
        surname: 'Prueba',
        email: 'ana@prueba.es',
        role: 'NEIGHBOR',
      },
      status: 'authenticated',
      error: null,
    });
  });
}

/** Monta la aplicación en la ruta indicada (el router lee el history de jsdom). */
function renderAt(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

afterEach(() => {
  act(() => {
    useAuthStore.setState({ token: null, user: null, status: 'idle', error: null });
  });
  localStorage.clear();
});

describe('árbol de rutas', () => {
  // La raíz resuelve al panel dentro del armazón autenticado.
  it('la ruta raíz renderiza el Dashboard dentro de AppLayout', async () => {
    authenticate();
    renderAt('/');

    // findBy* espera a que Suspense resuelva el chunk lazy de la vista.
    const main = await screen.findByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    // El panel aporta su h1 dentro del armazón autenticado.
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  // /403 tiene vista propia dentro del área protegida.
  it('/403 renderiza la vista de acceso denegado', async () => {
    authenticate();
    renderAt('/403');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' })
    ).toBeInTheDocument();
    // El enlace de salida de la vista de error apunta siempre a la raíz.
    expect(await screen.findByRole('link', { name: 'Volver al inicio' })).toHaveAttribute(
      'href',
      '/'
    );
  });

  // /meetings resuelve al listado de juntas dentro del armazón.
  it('/meetings renderiza el listado de juntas', async () => {
    authenticate();
    renderAt('/meetings');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Juntas y votaciones' })
    ).toBeInTheDocument();
  });

  // El detalle de junta resuelve con el id de la URL.
  it('/meetings/:meetingId renderiza el detalle de la junta', async () => {
    authenticate();
    server.use(
      http.get('*/api/v1/meetings/7', () =>
        envelope({
          meeting: {
            id_meeting: 7,
            id_community: 3,
            date: '2026-12-20',
            start_time: '18:00:00',
            end_time: '20:00:00',
            title: 'Junta General Ordinaria',
            agenda: null,
            minutes: null,
            state: 'SCHEDULED',
            created_at: '2026-12-01 09:00:00',
            updated_at: '2026-12-01 09:00:00',
          },
        }),
      ),
    );
    renderAt('/meetings/7');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Junta General Ordinaria',
      }),
    ).toBeInTheDocument();
  });

  // El detalle de votación resuelve con los ids de la URL.
  it('/meetings/:meetingId/votes/:voteId renderiza la votación', async () => {
    authenticate();
    server.use(
      http.get('*/api/v1/votes/9', () =>
        envelope({
          vote: {
            id_vote: 9,
            id_meeting: 7,
            created_by: 1,
            title: 'Instalación de placas solares',
            description: null,
            status: 'OPEN',
            opens_at: '2026-12-01 10:00:00',
            closes_at: '2026-12-20 20:00:00',
            created_at: '2026-12-01 09:00:00',
            updated_at: '2026-12-01 09:00:00',
          },
        }),
      ),
    );
    renderAt('/meetings/7/votes/9');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Instalación de placas solares',
      }),
    ).toBeInTheDocument();
  });

  // El perfil resuelve con la sesión: los datos salen del store, sin fetch.
  it('/profile renderiza el perfil', async () => {
    authenticate();
    renderAt('/profile');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mi perfil' }),
    ).toBeInTheDocument();
  });

  // El comodín * absorbe cualquier dirección desconocida y muestra el 404.
  it('una dirección desconocida cae en el comodín * y muestra el 404', async () => {
    // Dirección no registrada: la absorbe el comodín `*`.
    renderAt('/ruta-que-no-existe');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' })
    ).toBeInTheDocument();
    // Incluso en un error 404 la única salida sigue siendo el inicio.
    expect(await screen.findByRole('link', { name: 'Volver al inicio' })).toHaveAttribute(
      'href',
      '/'
    );
  });

  // Regla de jerarquía: un único h1 por vista renderizada.
  it('mantiene un único h1 por vista renderizada', async () => {
    authenticate();
    renderAt('/403');

    await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' });
    // getAllByRole devuelve todos: el recuento es la garantía real de jerarquía.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
