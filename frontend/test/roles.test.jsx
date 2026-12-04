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
  // Token sin usuario: el rol llega como null a la guarda.
  setRole(null);
  localStorage.clear();
});

describe('resolveHomePath / isRoleAllowed', () => {
  // Mapa de destinos por rol: base de RoleRedirect y de la entrada tras el login.
  it('resuelve el destino de cada rol', () => {
    // Los distintos roles comparten destino en v1, pero el mapa queda aislado para ampliarlo.
    expect(resolveHomePath('NEIGHBOR')).toBe('/');
    expect(resolveHomePath('PRESIDENT')).toBe('/');
    // Sin rol conocido se cae al destino por defecto, nunca a una ruta inexistente.
    expect(resolveHomePath(null)).toBe('/');
    expect(resolveHomePath('OTRO')).toBe('/');
  });

  // Lista blanca de roles: cualquier valor desconocido queda fuera.
  it('valida la lista blanca de roles', () => {
    expect(isRoleAllowed('PRESIDENT', ['PRESIDENT'])).toBe(true);
    expect(isRoleAllowed('NEIGHBOR', ['PRESIDENT'])).toBe(false);
    // Sin lista de permitidos no hay permiso implícito: por defecto se deniega.
    expect(isRoleAllowed('PRESIDENT', undefined)).toBe(false);
    // Un role null (token sin usuario) queda fuera de la lista blanca.
    expect(isRoleAllowed(null, ['NEIGHBOR', 'PRESIDENT'])).toBe(false);
  });
});

describe('RoleRedirect', () => {
  // Sin sesión el destino por rol no aplica: se va a /login.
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

    // Se comprueba el texto renderizado y, en la línea siguiente, la ruta final.
    expect(screen.getByText('Login')).toBeInTheDocument();
    // CurrentPath expone la URL del MemoryRouter para asertar la navegación.
    expect(screen.getByTestId('path')).toHaveTextContent('/login');
  });

  // Con sesión, RoleRedirect conduce a la ruta que corresponde al rol.
  it('con sesión conduce al destino del rol y muestra el contenido', () => {
    // Vecino autenticado: destino raíz y sin pasar por /login.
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
    // queryByText devuelve null cuando no está: la guarda no usó el login.
    expect(screen.queryByText('Login')).not.toBeInTheDocument();
  });
});

describe('AllowedRoles', () => {
  // Rol permitido: AllowedRoles renderiza su contenido sin redirigir.
  it('permite el paso al rol autorizado', () => {
    // Rol admitido por la lista blanca de esta ruta concreta.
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
    // La URL no cambia: la guarda deja pasar sin redirigir.
    expect(screen.getByTestId('path')).toHaveTextContent('/meetings/new');
  });

  // Rol no permitido: 403 conservando `from` para poder volver atrás.
  it('redirige a /403 al rol no autorizado conservando el origen', () => {
    // Vecino intentando entrar a una ruta reservada a presidentes.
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
    // El contenido protegido no llega a montarse.
    expect(screen.queryByText('Formulario de reunión')).not.toBeInTheDocument();
  });

  // Guarda anti-bucle: /403 vive dentro del propio AllowedRoles.
  it('no entra en bucle cuando el rol ya está en /403', () => {
    // Rol no autorizado ya posicionado en /403.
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
    // Se queda en /403: sin la comprobación de ruta habría bucle infinito.
    expect(screen.getByTestId('path')).toHaveTextContent('/403');
  });

  // role null (token sin usuario) se trata como no autorizado.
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

    // Sin rol no hay acceso, aunque la lista incluya otros roles válidos.
    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
  });
});
