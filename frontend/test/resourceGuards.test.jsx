import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import CommunityGuard from '../src/components/guards/CommunityGuard.jsx';
import OwnerGuard from '../src/components/guards/OwnerGuard.jsx';
import { useCommunityStore } from '../src/stores/communityStore.js';

/**
 * Guardas de recurso: comunidad asignada y propiedad del recurso
 * según la respuesta `403` del backend.
 */

/** Fija la membresía de prueba dentro de `act` para no generar avisos de React. */
function setMembership(membership) {
  act(() => {
    useCommunityStore.setState({ membership, community: null, status: 'idle', error: null });
  });
}

/** Muestra la ruta actual para poder asertar la navegación de `MemoryRouter`. */
function CurrentPath() {
  const { pathname } = useLocation();
  return <p data-testid="path">{pathname}</p>;
}

afterEach(() => {
  // Sin membresía no hay comunidad contra la que comparar.
  setMembership(null);
  localStorage.clear();
});

describe('CommunityGuard', () => {
  // Membresía correcta: la guarda deja pasar sin redirigir.
  it('permite el acceso cuando el communityId coincide con la membresía', () => {
    // Membresía activa de la comunidad 3, la misma de la URL.
    setMembership({ id_community: 3, housing: 'B', role: 'NEIGHBOR' });

    render(
      <MemoryRouter initialEntries={['/communities/3/issues']}>
        <CurrentPath />
        <Routes>
          <Route element={<CommunityGuard />}>
            <Route path="/communities/:communityId/issues" element={<p>Incidencias</p>} />
          </Route>
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    // La ruta de la comunidad 3 renderiza su contenido sin salir de la URL.
    expect(screen.getByText('Incidencias')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/communities/3/issues');
  });

  // Los params de ruta llegan como cadena, así que la comparación es tolerante.
  it('acepta la comparación aunque el parámetro llegue como cadena', () => {
    // El id es numérico en el store y cadena en la ruta; la comparación debe tolerarlo.
    setMembership({ id_community: 3, housing: null, role: 'NEIGHBOR' });

    render(
      <MemoryRouter initialEntries={['/communities/3/issues']}>
        <Routes>
          <Route element={<CommunityGuard />}>
            <Route path="/communities/:communityId/issues" element={<p>Incidencias</p>} />
          </Route>
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    // La tolerancia de tipos evita un falso negativo en la guarda.
    expect(screen.getByText('Incidencias')).toBeInTheDocument();
  });

  // Comunidad ajena: acceso denegado conservando el origen para volver.
  it('redirige a /403 cuando la comunidad no es la asignada', () => {
    setMembership({ id_community: 3, housing: 'B', role: 'NEIGHBOR' });

    render(
      // Se entra en la comunidad 7 teniendo membresía de la 3.
      <MemoryRouter initialEntries={['/communities/7/issues']}>
        <CurrentPath />
        <Routes>
          <Route element={<CommunityGuard />}>
            <Route path="/communities/:communityId/issues" element={<p>Incidencias</p>} />
          </Route>
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
    // Se navega a la vista de acceso denegado conservando el historial.
    expect(screen.getByTestId('path')).toHaveTextContent('/403');
    // El contenido protegido no llega a montarse en la rama denegada.
    expect(screen.queryByText('Incidencias')).not.toBeInTheDocument();
  });

  // Sin comunidad asignada no se puede entrar a ningún recurso de comunidad.
  it('redirige a /403 si el usuario no tiene comunidad asignada', () => {
    setMembership(null);

    render(
      <MemoryRouter initialEntries={['/communities/3/issues']}>
        <Routes>
          <Route element={<CommunityGuard />}>
            <Route path="/communities/:communityId/issues" element={<p>Incidencias</p>} />
          </Route>
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    // La ausencia de comunidad también termina en /403.
    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
  });
});

describe('OwnerGuard', () => {
  // Sin error el contenido se pinta tal cual, sin redirecciones.
  it('muestra el contenido cuando no hay error', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <Routes>
          <Route
            path="/issues/5"
            element={
              // Sin error la guarda es un simple passthrough del contenido.
              <OwnerGuard error={null}>
                <p>Detalle de la incidencia</p>
              </OwnerGuard>
            }
          />
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    // Se pinta tal cual, sin redirecciones.
    expect(screen.getByText('Detalle de la incidencia')).toBeInTheDocument();
  });

  // Solo el 403 se especializa: el resto de errores los gestiona la propia vista.
  it('muestra el contenido ante un error que no es 403', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <Routes>
          <Route
            path="/issues/5"
            element={
              // Un 500 no es un problema de permisos: lo gestiona la propia vista.
              <OwnerGuard error={{ status: 500, code: 'INTERNAL_ERROR' }}>
                <p>Detalle de la incidencia</p>
              </OwnerGuard>
            }
          />
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    // El error ajeno a los permisos no debe ocultar el contenido.
    expect(screen.getByText('Detalle de la incidencia')).toBeInTheDocument();
  });

  // 403 del backend (p. ej. no miembro) -> 403 de la aplicación.
  it('redirige a /403 ante un error 403 del backend', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <CurrentPath />
        <Routes>
          <Route
            path="/issues/5"
            element={
              // El 403 del backend se traduce en el 403 de la aplicación.
              <OwnerGuard error={{ status: 403, code: 'FORBIDDEN' }}>
                <p>Detalle de la incidencia</p>
              </OwnerGuard>
            }
          />
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/403');
    expect(screen.queryByText('Detalle de la incidencia')).not.toBeInTheDocument();
  });

  // El cliente normaliza a { code }, por eso también se comprueba FORBIDDEN.
  it('reconoce también el code FORBIDDEN sin status', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <Routes>
          <Route
            path="/issues/5"
            element={
              // El cliente normaliza el error a { code }, aunque venga sin status.
              <OwnerGuard error={{ code: 'FORBIDDEN' }}>
                <p>Detalle</p>
              </OwnerGuard>
            }
          />
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    // El resultado es el mismo por la rama que mira solo el code.
    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
  });
});
