import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EmptyState from '../src/components/ui/EmptyState.jsx';
import ErrorState from '../src/components/ui/ErrorState.jsx';
import Skeleton from '../src/components/ui/Skeleton.jsx';
import Toast from '../src/components/ui/Toast.jsx';

/**
 * Feedback del kit UI: `Toast` (anuncio + auto-cierre), `Skeleton`
 * (dimensiones estables), `EmptyState` y `ErrorState` (código + reintento).
 */

describe('Toast', () => {
  // El auto-cierre se prueba con reloj controlado (5 s por defecto).
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // El estado nunca se comunica solo por color: rol + icono + texto.
  it('anuncia con role="alert" los errores y role="status" el resto', () => {
    const { rerender } = render(<Toast message="Reserva creada" type="success" />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');

    rerender(<Toast message="No se pudo guardar" type="error" />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('aria-live', 'assertive');
    expect(alert).toHaveTextContent('No se pudo guardar');

    // `danger` es alias documentado de `error`.
    rerender(<Toast message="Rechazada" type="danger" />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  // El store no tiene timers: el cierre lo decide este componente.
  it('se cierra solo tras la duración indicada', () => {
    const onClose = vi.fn();
    render(<Toast message="Guardado" duration={2000} onClose={onClose} />);

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // WCAG 2.2.1: el tiempo de visualización se puede pausar.
  it('pausa el auto-cierre con el puntero y reanuda conservando el restante', () => {
    const onClose = vi.fn();
    render(<Toast message="Guardado" duration={2000} onClose={onClose} />);
    const toast = screen.getByRole('status');

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    fireEvent.mouseEnter(toast);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseLeave(toast);
    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Sin `onClose` no hay temporizador ni botón (solo lectura).
  it('sin onClose no se cierra solo y carece de botón «Cerrar»', () => {
    render(<Toast message="Informativo" duration={1000} />);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull();
  });

  // El botón manual invoca onClose (cierre accesible por teclado).
  it('cierra con el botón «Cerrar»', () => {
    const onClose = vi.fn();
    render(<Toast message="Guardado" duration={0} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Sin mensaje no se emite nada (evita toasts vacíos en el host).
  it('no renderiza nada sin mensaje', () => {
    const { container } = render(<Toast message="" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Skeleton', () => {
  // Decorativo: la región de carga la nombra la vista (F1.7c).
  it('es decorativo (aria-hidden) y pinta una línea de texto por defecto', () => {
    const { container } = render(<Skeleton />);
    const bar = container.firstChild;

    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar).toBeInTheDocument();
  });

  // CLS: las dimensiones llegan por estilo (excepción dinámica permitida).
  it('aplica dimensiones estables y apila la última línea acortada', () => {
    const { container } = render(
      <Skeleton lines={3} width={320} height={14} />,
    );
    const stack = container.firstChild;

    // jsdom normaliza las dimensiones a px al leer el estilo computado.
    expect(stack).toHaveStyle({ width: '320px' });
    const bars = stack.querySelectorAll('span');
    expect(bars).toHaveLength(3);
    expect(bars[0]).toHaveStyle({ height: '14px' });
    // La última línea es más corta: simula el fin de un párrafo.
    expect(bars[2].className).toContain('line-short');
  });

  it('admite las variantes circle y rect', () => {
    const { container, rerender } = render(<Skeleton variant="circle" />);
    expect(container.firstChild.className).toContain('variant-circle');

    rerender(<Skeleton variant="rect" height="120px" />);
    expect(container.firstChild).toHaveStyle({ height: '120px' });
  });
});

describe('EmptyState', () => {
  // Título, mensaje y acción primaria, con jerarquía configurable.
  it('renderiza título (h2 por defecto), mensaje y acción', () => {
    render(
      <EmptyState
        title="Sin incidencias"
        action={<button type="button">Crear incidencia</button>}
      >
        Todavía no has reportado nada.
      </EmptyState>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Sin incidencias' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Todavía no has reportado nada.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Crear incidencia' }),
    ).toBeInTheDocument();
  });

  // `titleAs` permite encajar en la jerarquía de la vista.
  it('respeta el nivel de encabezado indicado en titleAs', () => {
    render(<EmptyState title="Nada por aquí" titleAs="h3" />);

    expect(
      screen.getByRole('heading', { level: 3, name: 'Nada por aquí' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });
});

describe('ErrorState', () => {
  // Forma de ApiError: { code, message } — sin detalles internos.
  it('muestra el mensaje y el código del error normalizado', () => {
    render(
      <ErrorState
        error={{ code: 'NETWORK_ERROR', message: 'Sin conexión con el servidor.' }}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Sin conexión con el servidor.',
    );
    expect(screen.getByText('NETWORK_ERROR')).toBeInTheDocument();
    // Solo el código: nada de stack ni details.
    expect(screen.queryByText(/details/i)).toBeNull();
  });

  // El reintento es la acción primaria esperada en toda vista.
  it('ofrece el botón de reintento que invoca onRetry', () => {
    const onRetry = vi.fn();
    render(<ErrorState error="Algo falló" onRetry={onRetry} />);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  // Sin error ni mensaje: texto genérico en español (nada de pantalla en blanco).
  it('usa un mensaje genérico en español sin código ni botón', () => {
    render(<ErrorState />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'No se pudo cargar la información.',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
