import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AsyncState from '../src/components/states/AsyncState.jsx';
import EmptyState from '../src/components/ui/EmptyState.jsx';

/**
 * `AsyncState`: patrón único `loading`/`empty`/`error` sobre la salida
 * de `useApi`. Prioridades, región de carga accesible y
 * personalización por la vista.
 */

describe('AsyncState', () => {
  // Región accesible: role=status + sr-only, promesa del JSDoc de Skeleton.
  it('anuncia la carga con role="status" y texto sr-only', () => {
    render(
      <AsyncState loading>
        {() => <p>Contenido</p>}
      </AsyncState>,
    );

    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(within(region).getByText('Cargando…')).toBeInTheDocument();
    expect(screen.queryByText('Contenido')).toBeNull();
  });

  // «Sin datos aún» equivale a carga: sin destello de EmptyState en la
  // primera pintura (useApi ejecuta en useEffect, después del primer render).
  it('trata data == null sin error como carga, no como vacío', () => {
    render(
      <AsyncState data={null} error={null} loading={false}>
        {() => <p>Contenido</p>}
      </AsyncState>,
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('Sin resultados')).toBeNull();
  });

  // El skeleton personalizado va envuelto en la región accesible.
  it('envuelve el skeleton personalizado en la región de carga', () => {
    render(
      <AsyncState loading skeleton={<p>Tabla cargando</p>}>
        {() => <p>Contenido</p>}
      </AsyncState>,
    );

    const region = screen.getByRole('status');
    expect(within(region).getByText('Tabla cargando')).toBeInTheDocument();
    expect(within(region).getByText('Cargando…')).toBeInTheDocument();
  });

  // Prioridad documentada: carga > error (durante recarga no se muestra
  // el error superado ni la lista antigua).
  it('la carga tiene prioridad sobre un error presente', () => {
    render(
      <AsyncState loading error={{ code: 'NETWORK_ERROR', message: 'Sin red' }}>
        {() => <p>Contenido</p>}
      </AsyncState>,
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Error → ErrorState con role="alert" e reintento (refetch).
  it('muestra el error con role="alert" e invoca onRetry', () => {
    const onRetry = vi.fn();
    render(
      <AsyncState
        error={{ code: 'NETWORK_ERROR', message: 'Sin conexión con el servidor.' }}
        data={null}
        onRetry={onRetry}
      >
        {() => <p>Contenido</p>}
      </AsyncState>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Sin conexión con el servidor.');

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  // Vacío por defecto (lista vacía) → EmptyState «Sin resultados».
  it('muestra EmptyState por defecto con la lista vacía', () => {
    render(
      <AsyncState data={[]} error={null} loading={false}>
        {() => <p>Contenido</p>}
      </AsyncState>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Sin resultados' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Contenido')).toBeNull();
  });

  // Payload con forma: el consumidor aporta isEmpty y empty.
  it('aplica isEmpty y empty personalizados', () => {
    render(
      <AsyncState
        data={{ items: [] }}
        error={null}
        loading={false}
        isEmpty={(value) => value.items.length === 0}
        empty={<EmptyState title="Sin incidencias" message="Crea la primera." />}
      >
        {() => <p>Contenido</p>}
      </AsyncState>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Sin incidencias' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sin resultados')).toBeNull();
  });

  // Estado listo: render prop recibe los datos.
  it('invoca children(data) cuando hay contenido', () => {
    const rows = [{ id: 1, title: 'Fuga en el portal' }];

    render(
      <AsyncState data={rows} error={null} loading={false}>
        {(items) => <p>{items[0].title}</p>}
      </AsyncState>,
    );

    expect(screen.getByText('Fuga en el portal')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  // También admite children como nodo directo (sin render prop).
  it('acepta children como nodo directo', () => {
    render(
      <AsyncState data={[1, 2]} error={null} loading={false}>
        <p>Contenido estático</p>
      </AsyncState>,
    );

    expect(screen.getByText('Contenido estático')).toBeInTheDocument();
  });
});
