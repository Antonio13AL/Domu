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
  // jsdom expone scrollTo como mock; se limpia para aislar cada test.
  window.scrollTo.mockClear();
});

afterEach(() => {
  act(() => {
    useAuthStore.setState({ token: null, user: null, status: 'idle', error: null });
  });
  localStorage.clear();
});

describe('AppLayout', () => {
  // El salto de contenido es el primer elemento focuseable del documento.
  it('ofrece el SkipLink como primer elemento y main como destino', async () => {
    authenticate();
    renderAt('/403');

    await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' });

    // Se localiza por su nombre accesible, nunca por clase CSS.
    const skipLink = screen.getByRole('link', { name: 'Saltar al contenido principal' });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');
    // Comprobación de orden real en el DOM: el salto va ANTES del main.
    expect(skipLink.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Outlet es lo que hace que el armazón envuelva a la vista activa de la ruta.
  it('renderiza el contenido de la ruta dentro del Outlet', async () => {
    authenticate();
    renderAt('/403');

    // El h1 lo aporta la vista, no el armazón: ahí está el Outlet.
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  // Una navegación nueva empieza arriba: el scroll no debe arrastrarse entre rutas.
  it('restaura el scroll a la posición inicial al montar una ruta', async () => {
    authenticate();
    renderAt('/403');

    await screen.findByRole('heading', { level: 1, name: 'Acceso denegado' });
    // Nueva navegación: el contenido empieza en la parte superior.
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe('AuthLayout', () => {
  // AuthLayout aporta su marca y su main propios a las vistas públicas.
  it('sirve /login con su marca, SkipLink y main', async () => {
    renderAt('/login');

    expect(await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })).toBeInTheDocument();
    // La marca la aporta el armazón público, no la vista de acceso.
    expect(screen.getByText(/Domu · Private Ops/i)).toBeInTheDocument();
    expect(screen.getByText(/Portal Residencial Activo/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Tu comunidad, conectada y transparente' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Saltar al contenido principal' })).toHaveAttribute(
      'href',
      '#main-content'
    );
    // Su main propio es el destino del skip link también en rutas públicas.
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
  });

  // La vista aporta su h1: el armazón no debe duplicarlo.
  it('no duplica el h1 de la vista dentro del armazón', async () => {
    renderAt('/login');

    await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' });
    // Recuento total en el documento: un único h1.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  // Landmarks de la página de acceso: banner, main, contentinfo y aside.
  it('expone los landmarks de la página de acceso', async () => {
    renderAt('/login');

    await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' });
    // banner = header del armazón; contentinfo = footer con la información legal.
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(
      // El aside se asocia mediante aria-labelledby al titular del panel lateral.
      screen.getByLabelText('Tu comunidad, conectada y transparente')
    ).toBeInTheDocument();
  });

  // El enlace de vuelta es opcional: solo se muestra cuando se solicita.
  it('muestra el enlace de vuelta solo si se le pasa', () => {
    // Se reutiliza el mismo montaje para probar con y sin la prop.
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

    // Sin backLink no queda ningún enlace colgando en el armazón.
    expect(screen.queryByRole('link', { name: 'Regístrate' })).not.toBeInTheDocument();
  });
});
