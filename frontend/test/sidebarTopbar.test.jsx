import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import { useAuthStore } from '../src/stores/authStore.js';
import { resetUiStore, useUiStore } from '../src/stores/uiStore.js';

/**
 * `Sidebar` y `Topbar` del `AppLayout`: enlaces reales con `NavLink`,
 * datos de sesión desde `authStore`, cajón móvil y cierre de sesión.
 * Sin selector de roles simulado ni datos del prototipo original.
 */

/** Fija una sesión de prueba para entrar en las rutas protegidas. */
function authenticate() {
  act(() => {
    useAuthStore.setState({
      token: 'token-de-prueba',
      user: { id_user: 1, name: 'Ana', surname: 'Prueba', role: 'NEIGHBOR' },
      status: 'authenticated',
      error: null,
    });
  });
}

/** Monta la aplicación en la ruta indicada. */
function renderAt(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

beforeEach(() => {
  resetUiStore();
  window.scrollTo.mockClear();
});

afterEach(() => {
  act(() => {
    useAuthStore.setState({ token: null, user: null, status: 'idle', error: null });
    resetUiStore();
  });
  localStorage.clear();
});

describe('Sidebar', () => {
  it('expone la navegación principal con enlaces reales (NavLink)', async () => {
    authenticate();
    renderAt('/');

    const aside = await screen.findByRole('complementary', { name: 'Panel lateral' });
    expect(aside).toHaveAttribute('id', 'app-sidebar');

    const nav = within(aside).getByRole('navigation', { name: 'Navegación principal' });
    const link = within(nav).getByRole('link', { name: 'Inicio' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('muestra la marca local y no datos del prototipo', async () => {
    authenticate();
    renderAt('/');

    const aside = await screen.findByRole('complementary', { name: 'Panel lateral' });
    expect(within(aside).getByText('Domu')).toBeInTheDocument();
    expect(within(aside).getByText('Tu comunidad en un clic')).toBeInTheDocument();

    // Logo local de `public/`, nunca una URL remota (en el panel).
    const logo = aside.querySelector('img');
    expect(logo).toHaveAttribute('src', '/domu-icon.png');
    expect(aside.querySelector('img[src^="http"]')).toBeNull();

    // Sin contadores ni accesos falsos del prototipo.
    expect(aside.textContent).not.toMatch(/2 activas/);
    expect(within(aside).queryByRole('button')).toBeNull();
  });
});

describe('Topbar', () => {
  it('muestra los datos reales de la sesión sin selector de roles', async () => {
    authenticate();
    renderAt('/');

    const banner = await screen.findByRole('banner');
    expect(within(banner).getByText('Ana')).toBeInTheDocument();
    expect(within(banner).getByText('Vecino')).toBeInTheDocument();
    expect(within(banner).getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();

    // Nada de roles falsos ni usuarios del prototipo.
    expect(within(banner).queryByRole('button', { name: 'Presidente' })).toBeNull();
    expect(within(banner).queryByRole('button', { name: 'Administrador' })).toBeNull();
    expect(within(banner).queryByText('Álvaro M.')).toBeNull();
    expect(within(banner).queryByRole('img')).toBeNull();
  });

  it('cierra la sesión y vuelve a /login', async () => {
    authenticate();
    renderAt('/');

    const logoutButton = await screen.findByRole('button', { name: 'Cerrar sesión' });
    await userEvent.click(logoutButton);

    expect(await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(useAuthStore.getState().token).toBeNull();
  });
});

describe('cajón lateral', () => {
  it('alterna con aria-expanded, mueve el foco y responde a Escape', async () => {
    authenticate();
    renderAt('/');

    const toggle = await screen.findByRole('button', { name: 'Abrir menú de navegación' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'app-sidebar');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(useUiStore.getState().sidebarOpen).toBe(true);
    expect(screen.getByRole('link', { name: 'Inicio' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    expect(useUiStore.getState().sidebarOpen).toBe(false);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('se cierra con el velo y al navegar desde un enlace', async () => {
    authenticate();
    renderAt('/403');
    await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' });

    const toggle = screen.getByRole('button', { name: 'Abrir menú de navegación' });
    await userEvent.click(toggle);
    expect(useUiStore.getState().sidebarOpen).toBe(true);

    // Velo: el panel se descarta tocando fuera.
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar menú lateral' }));
    expect(useUiStore.getState().sidebarOpen).toBe(false);

    // Navegar desde el enlace también lo pliega.
    await userEvent.click(toggle);
    const aside = screen.getByRole('complementary', { name: 'Panel lateral' });
    await userEvent.click(within(aside).getByRole('link', { name: 'Inicio' }));

    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(useUiStore.getState().sidebarOpen).toBe(false);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
