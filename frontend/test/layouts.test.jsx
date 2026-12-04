import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import AuthLayout from '../src/components/layout/AuthLayout.jsx';
import { useAuthStore } from '../src/stores/authStore.js';

/**
 * Layouts: `SkipLink`, landmarks y restauración de scroll en
 * `AppLayout`, y el armazón neutro de `AuthLayout`.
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
  window.scrollTo.mockClear();
});

afterEach(() => {
  act(() => {
    useAuthStore.setState({ token: null, user: null, status: 'idle', error: null });
  });
  localStorage.clear();
});

describe('AppLayout', () => {
  it('ofrece el SkipLink como primer elemento y main como destino', async () => {
    authenticate();
    renderAt('/403');

    await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' });

    const skipLink = screen.getByRole('link', { name: 'Saltar al contenido principal' });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');
    expect(skipLink.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renderiza el contenido de la ruta dentro del Outlet', async () => {
    authenticate();
    renderAt('/403');

    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('restaura el scroll a la posición inicial al montar una ruta', async () => {
    authenticate();
    renderAt('/403');

    await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' });
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe('AuthLayout', () => {
  it('sirve /login con su marca, SkipLink y main', async () => {
    renderAt('/login');

    expect(await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })).toBeInTheDocument();
    expect(screen.getByText(/Domu · Private Ops/i)).toBeInTheDocument();
    expect(screen.getByText(/Portal Residencial Activo/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Tu comunidad, conectada y transparente' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Saltar al contenido principal' })).toHaveAttribute(
      'href',
      '#main-content'
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
  });

  it('no duplica el h1 de la vista dentro del armazón', async () => {
    renderAt('/login');

    await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('expone los landmarks de la página de acceso', async () => {
    renderAt('/login');

    await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' });
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Tu comunidad, conectada y transparente')
    ).toBeInTheDocument();
  });

  it('muestra el enlace de vuelta solo si se le pasa', () => {
    const { rerender } = render(
      <MemoryRouter>
        <AuthLayout backLink={{ to: '/register', label: 'Regístrate' }}>
          <p>Contenido</p>
        </AuthLayout>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Regístrate' })).toHaveAttribute('href', '/register');

    rerender(
      <MemoryRouter>
        <AuthLayout>
          <p>Contenido</p>
        </AuthLayout>
      </MemoryRouter>
    );

    expect(screen.queryByRole('link', { name: 'Regístrate' })).not.toBeInTheDocument();
  });
});
