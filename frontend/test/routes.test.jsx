import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import { useAuthStore } from '../src/stores/authStore.js';

/**
 * Smoke del árbol de rutas: comprueba que `BrowserRouter`
 * resuelve cada dirección a su vista y que el comodín `*` muestra el 404.
 *
 * Las vistas se importan con `React.lazy`, así que las consultas esperan a
 * que `Suspense` resuelva el chunk (`findBy*`).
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
