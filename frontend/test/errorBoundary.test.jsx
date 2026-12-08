import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../src/components/layout/ErrorBoundary.jsx';

/**
 * `ErrorBoundary`: captura errores de render, muestra un fallback
 * accesible con reintento, registra el error y nunca filtra internals.
 */

/** Controla si el hijo lanza (para probar el reintento). */
let shouldThrow = true;

/** Hijo que falla mientras `shouldThrow` sea `true`. */
function Bomb() {
  if (shouldThrow) {
    throw new Error('Fallo interno de prueba con detalle secreto');
  }
  return <p>Contenido recuperado</p>;
}

describe('ErrorBoundary', () => {
  let errorSpy;

  beforeEach(() => {
    shouldThrow = true;
    // React también registra el error capturado; se silencia la salida
    // de la suite y se afirma el registro propio después.
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  // Sin error, el límite es transparente.
  it('renderiza los hijos cuando no hay error', () => {
    render(
      <ErrorBoundary>
        <p>Contenido normal</p>
      </ErrorBoundary>,
    );

    expect(screen.getByText('Contenido normal')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Fallback accesible: anuncio inmediato, h1 único y acción de reintento.
  it('captura el error y ofrece un fallback accesible con reintento', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Algo salió mal');
    // El fallback sustituye a toda la página: su título es el h1.
    expect(
      screen.getByRole('heading', { level: 1, name: 'Algo salió mal' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Reintentar' }),
    ).toBeInTheDocument();
    // Nunca el árbol roto.
    expect(screen.queryByText(/Fallo interno/)).toBeNull();
  });

  // Seguridad: el mensaje crudo del error no llega al DOM.
  it('no expone el mensaje crudo ni la pila del error', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.queryByText(/detalle secreto/)).toBeNull();
    expect(screen.queryByText(/Bomb/)).toBeNull();
  });

  // Registro: el error y su componentStack van a consola con prefijo filtrable.
  it('registra el error en consola con el prefijo [ErrorBoundary]', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    const boundaryLogs = errorSpy.mock.calls.filter((args) =>
      String(args[0]).includes('[ErrorBoundary]'),
    );
    expect(boundaryLogs.length).toBeGreaterThan(0);
    expect(boundaryLogs[0][1]).toBeInstanceOf(Error);
    expect(boundaryLogs[0][1].message).toContain('detalle secreto');
    // El tercer argumento es el componentStack de React.
    expect(typeof boundaryLogs[0][2]).toBe('string');
  });

  // Reintento: limpia el estado y vuelve a montar los hijos.
  it('al reintentar vuelve a montar los hijos y recupera la pantalla', async () => {
    const user = userEvent.setup();
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    // El fallo se resuelve y se reintenta.
    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(screen.getByText('Contenido recuperado')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Si el hijo vuelve a fallar, el límite recaptura (nunca pantalla en blanco).
  it('recaptura si el hijo vuelve a fallar tras el reintento', async () => {
    const user = userEvent.setup();
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    // Se reintenta sin resolver el fallo subyacente.
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Contenido recuperado')).toBeNull();
  });
});
