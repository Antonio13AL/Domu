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
  setMembership(null);
  localStorage.clear();
});

describe('CommunityGuard', () => {
  it('permite el acceso cuando el communityId coincide con la membresía', () => {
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

    expect(screen.getByText('Incidencias')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/communities/3/issues');
  });

  it('acepta la comparación aunque el parámetro llegue como cadena', () => {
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

    expect(screen.getByText('Incidencias')).toBeInTheDocument();
  });

  it('redirige a /403 cuando la comunidad no es la asignada', () => {
    setMembership({ id_community: 3, housing: 'B', role: 'NEIGHBOR' });

    render(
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
    expect(screen.getByTestId('path')).toHaveTextContent('/403');
    expect(screen.queryByText('Incidencias')).not.toBeInTheDocument();
  });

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

    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
  });
});

describe('OwnerGuard', () => {
  it('muestra el contenido cuando no hay error', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <Routes>
          <Route
            path="/issues/5"
            element={
              <OwnerGuard error={null}>
                <p>Detalle de la incidencia</p>
              </OwnerGuard>
            }
          />
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Detalle de la incidencia')).toBeInTheDocument();
  });

  it('muestra el contenido ante un error que no es 403', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <Routes>
          <Route
            path="/issues/5"
            element={
              <OwnerGuard error={{ status: 500, code: 'INTERNAL_ERROR' }}>
                <p>Detalle de la incidencia</p>
              </OwnerGuard>
            }
          />
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Detalle de la incidencia')).toBeInTheDocument();
  });

  it('redirige a /403 ante un error 403 del backend', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <CurrentPath />
        <Routes>
          <Route
            path="/issues/5"
            element={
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

  it('reconoce también el code FORBIDDEN sin status', () => {
    render(
      <MemoryRouter initialEntries={['/issues/5']}>
        <Routes>
          <Route
            path="/issues/5"
            element={
              <OwnerGuard error={{ code: 'FORBIDDEN' }}>
                <p>Detalle</p>
              </OwnerGuard>
            }
          />
          <Route path="/403" element={<p>Acceso denegado</p>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
  });
});
