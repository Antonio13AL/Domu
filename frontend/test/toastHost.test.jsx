import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastHost from '../src/components/layout/ToastHost.jsx';
import {
  MAX_TOASTS,
  resetUiStore,
  useUiStore,
} from '../src/stores/uiStore.js';

/**
 * `ToastHost`: pinta la cola de `uiStore` en regiones `aria-live`
 * persistentes, sin anidamiento, con cierre manual y automático.
 */

/** Encola un toast en el store (como haría cualquier vista). */
function enqueueToast(options) {
  act(() => {
    useUiStore.getState().showToast(options);
  });
}

describe('ToastHost', () => {
  beforeEach(() => {
    resetUiStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Persistencia: la región debe existir antes que el contenido para
  // que los lectores de pantalla anuncien de forma fiable.
  it('mantiene ambas regiones aria-live montadas aunque no haya toasts', () => {
    const { container } = render(<ToastHost />);

    expect(container.querySelector('[aria-live="assertive"]')).not.toBeNull();
    expect(container.querySelector('[aria-live="polite"]')).not.toBeNull();
    expect(
      screen.getByRole('region', { name: 'Notificaciones' }),
    ).toBeInTheDocument();
  });

  // Enrutado por tipo: error → assertive, resto → polite.
  it('envía los errores a la región assertive y el resto a la polite', () => {
    render(<ToastHost />);
    enqueueToast({ message: 'No se pudo guardar', type: 'error' });
    enqueueToast({ message: 'Reserva creada', type: 'success' });
    enqueueToast({ message: 'Aviso de cuota', type: 'warning' });

    const assertive = document.querySelector('[aria-live="assertive"]');
    const polite = document.querySelector('[aria-live="polite"]');

    expect(within(assertive).getByText('No se pudo guardar')).toBeInTheDocument();
    expect(within(polite).getByText('Reserva creada')).toBeInTheDocument();
    expect(within(polite).getByText('Aviso de cuota')).toBeInTheDocument();
    expect(within(assertive).queryByText('Reserva creada')).toBeNull();
  });

  // Sin regiones anidadas: el anuncio lo controla el host (role="none").
  it('renderiza cada toast sin rol ni aria-live propios', () => {
    render(<ToastHost />);
    enqueueToast({ message: 'Guardado', type: 'success' });

    const polite = document.querySelector('[aria-live="polite"]');
    const toast = polite.firstElementChild;

    expect(toast).not.toHaveAttribute('role');
    expect(toast).not.toHaveAttribute('aria-live');
  });

  // Cierre accesible: el botón «Cerrar» retira del store y del DOM.
  it('cierra con el botón «Cerrar» y vacía la región', async () => {
    render(<ToastHost />);
    enqueueToast({ message: 'Guardado', type: 'success' });

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    await waitFor(() => {
      expect(useUiStore.getState().toasts).toHaveLength(0);
    });
    expect(
      document.querySelector('[aria-live="polite"]'),
    ).toBeEmptyDOMElement();
  });

  // Cierre automático: el host no tiene timers; el Toast usa `duration`
  // y avisa al store. Tras `act` el estado ya está
  // confirmado: se afirma síncrono (como en `feedback.test.jsx`), sin
  // `waitFor`, que con relojes falsos entra en bucle.
  it('el toast se retira solo al vencer su duration', () => {
    vi.useFakeTimers();
    render(<ToastHost />);
    enqueueToast({ message: 'Guardado', type: 'success', duration: 2000 });

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(useUiStore.getState().toasts).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(useUiStore.getState().toasts).toHaveLength(0);
    expect(document.querySelector('[aria-live="polite"]')).toBeEmptyDOMElement();
  });

  // La cola la impone el store (MAX_TOASTS): el host solo la pinta.
  it('respeta el límite de cola del store', () => {
    render(<ToastHost />);

    for (let i = 0; i < MAX_TOASTS + 2; i += 1) {
      enqueueToast({ message: `Aviso ${i}`, type: 'info' });
    }

    const polite = document.querySelector('[aria-live="polite"]');
    expect(within(polite).getAllByRole('button', { name: 'Cerrar' })).toHaveLength(
      MAX_TOASTS,
    );
    // Los más antiguos se descartaron.
    expect(within(polite).queryByText('Aviso 0')).toBeNull();
    expect(within(polite).getByText(`Aviso ${MAX_TOASTS + 1}`)).toBeInTheDocument();
  });

  // El store nunca recibe `duration=0`: showToast lo normaliza a > 0,
  // así todo toast del host se cierra solo (o por botón).
  it('normaliza la duration inválida a la del store', async () => {
    vi.useFakeTimers();
    render(<ToastHost />);
    enqueueToast({ message: 'Raro', type: 'info', duration: -5 });

    const toast = useUiStore.getState().toasts[0];
    expect(toast.duration).toBeGreaterThan(0);
  });
});
