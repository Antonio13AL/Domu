import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import AllowedRoles from '../src/components/guards/AllowedRoles.jsx';
import RoleRedirect from '../src/components/guards/RoleRedirect.jsx';
import { useAuthStore } from '../src/stores/authStore.js';
import { isRoleAllowed, resolveHomePath } from '../src/utils/permissions.js';

/**
 * Guardas de rol: destino por rol y respuesta `403` ante un rol
 * no autorizado. Se prueban con `MemoryRouter` para aislarlas del árbol real.
 */

/** Fija un rol de prueba dentro de `act` para no generar avisos de React. */
function setRole(role) {
  act(() => {
    useAuthStore.setState({
      token: role ? 'token-de-prueba' : null,
      user: role ? { id_user: 1, name: 'Ana', surname: 'Prueba', role } : null,
      status: role ? 'authenticated' : 'idle',
      error: null,
    });
  });
}

/** Muestra la ruta actual para poder asertar la navegación de `MemoryRouter`. */
function CurrentPath() {
  const { pathname } = useLocation();
  return <p data-testid="path">{pathname}</p>;
}

afterEach(() => {
  setRole(null);
  localStorage.clear();
});

describe('resolveHomePath / isRoleAllowed', () => {
  it('resuelve el destino de cada rol', () => {
    expect(resolveHomePath('NEIGHBOR')).toBe('/');
    expect(resolveHomePath('PRESIDENT')).toBe('/');
    expect(resolveHomePath(null)).toBe('/');
    expect(resolveHomePath('OTRO')).toBe('/');
  });

  it('valida la lista blanca de roles', () => {
    expect(isRoleAllowed('PRESIDENT', ['PRESIDENT'])).toBe(true);
    expect(isRoleAllowed('NEIGHBOR', ['PRESIDENT'])).toBe(false);
    expect(isRoleAllowed('PRESIDENT', undefined)).toBe(false);
    expect(isRoleAllowed(null, ['NEIGHBOR', 'PRESIDENT'])).toBe(false);
  });
});

describe('RoleRedirect', () => {
  it('sin sesión redirige a /login', () => {
    render(
      <MemoryRouter initialEntries={['/otra']}>
        <CurrentPath />
        <Routes>
          <Route path="/" element={<p>Panel</p>} />
          <Route path="/login" element={<p>Login</p>} />
          <Route
            path="*"
            element={
              <RoleRedirect>
                <p>Panel</p>
              </RoleRedirect>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/login');
  });

  it('con sesión conduce al destino del rol y muestra el contenido', () => {
    setRole('NEIGHBOR');

    render(
      <MemoryRouter initialEntries={['/otra']}>
        <CurrentPath />
        <Routes>
          <Route
            path="/"
            element={
              <RoleRedirect>
                <p>Panel</p>
              </RoleRedirect>
            }
          />
          <Route path="/login" element={<p>Login</p>} />
          <Route
            path="*"
            element={
              <RoleRedirect>
                <p>Panel</p>
              </RoleRedirect>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Panel')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/');
    expect(screen.queryByText('Login')).not.toBeInTheDocument();
  });
});

describe('AllowedRoles', () => {
  it('permite el paso al rol autorizado', () => {
    setRole('PRESIDENT');

    render(
      <MemoryRouter initialEntries={['/meetings/new']}>
        <CurrentPath />
        <Routes>
          <Route
            element={<AllowedRoles allowedRoles={['PRESIDENT']} />}
          >
            <Route path="/meetings/new" element={<p>Formulario de reunión</p>} />
          </Route>
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Formulario de reunión')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/meetings/new');
  });

  it('redirige a /403 al rol no autorizado conservando el origen', () => {
    setRole('NEIGHBOR');

    render(
      <MemoryRouter initialEntries={['/meetings/new']}>
        <CurrentPath />
        <Routes>
          <Route element={<AllowedRoles allowedRoles={['PRESIDENT']} />}>
            <Route path="/meetings/new" element={<p>Formulario de reunión</p>} />
          </Route>
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/403');
    expect(screen.queryByText('Formulario de reunión')).not.toBeInTheDocument();
  });

  it('no entra en bucle cuando el rol ya está en /403', () => {
    setRole('NEIGHBOR');

    render(
      <MemoryRouter initialEntries={['/403']}>
        <CurrentPath />
        <Routes>
          <Route element={<AllowedRoles allowedRoles={['PRESIDENT']} />}>
            <Route path="/403" element={<p>Acceso denegado</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/403');
  });

  it('trata un usuario sin rol como no autorizado', () => {
    setRole(null);

    render(
      <MemoryRouter initialEntries={['/meetings/new']}>
        <Routes>
          <Route element={<AllowedRoles allowedRoles={['NEIGHBOR', 'PRESIDENT']} />}>
            <Route path="/meetings/new" element={<p>Formulario</p>} />
          </Route>
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
  });
});
