import { useEffect, useRef } from 'react';

/**
 * Selector de elementos enfocables dentro de un diálogo.
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Contador de bloqueos de scroll: permite apilar diálogos (p. ej.
 */
let scrollLocks = 0;
let previousOverflow = '';

/** Bloquea el scroll del `body` (idempotente con apilamiento). */
function lockScroll() {
  if (scrollLocks === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

/** Libera un bloqueo de scroll; restaura el valor original al llegar a 0. */
function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) {
    document.body.style.overflow = previousOverflow;
  }
}

/**
 * Devuelve los elementos tabulables de un contenedor, en orden DOM.
 *
 * @param {HTMLElement} container - Contenedor a inspeccionar.
 * @returns {HTMLElement[]} Elementos enfocables.
 */
function getFocusable(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
}

/**
 * Hook `useFocusTrap`: trampa de foco, `Escape`, cierre por scrim y foco inicial.
 *
 * @param {boolean} active - ¿Trampa activa (diálogo abierto)?
 * @param {Object} options
 * @param {import('react').RefObject<HTMLElement|null>} options.containerRef - Panel del diálogo.
 * @param {import('react').RefObject<HTMLElement|null>} [options.overlayRef] - Overlay (scrim) del diálogo.
 * @param {() => void} [options.onDismiss] - Cierra el diálogo (`Escape` o scrim).
 * @param {import('react').RefObject<HTMLElement|null>} [options.initialFocusRef] - Elemento que recibe el foco inicial.
 * @returns {void}
 */
export function useFocusTrap(
  active,
  { containerRef, overlayRef, onDismiss, initialFocusRef } = {},
) {
  /** Foco previo a abrir: solo se guarda si estaba fuera del diálogo. */
  const previousFocusRef = useRef(null);

  // Foco: mover al abrir y restaurar al cerrar.
  useEffect(() => {
    if (!active) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    lockScroll();

    const current = document.activeElement;
    if (
      current &&
      current !== document.body &&
      !container.contains(current) &&
      !previousFocusRef.current
    ) {
      previousFocusRef.current = current;
    }

    const target =
      initialFocusRef?.current ?? getFocusable(container)[0] ?? container;
    target.focus();

    return () => {
      unlockScroll();
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous && document.contains(previous)) {
        previous.focus();
      }
    };
  }, [active, containerRef, initialFocusRef]);

  // Listeners: Escape (con gated por foco) y clic en el scrim.
  useEffect(() => {
    if (!active) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        const focused = document.activeElement;
        const inside = focused ? container.contains(focused) : false;
        const noFocus = !focused || focused === document.body;
        if (inside || noFocus) onDismiss?.();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusables = getFocusable(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement;
      const inside = current ? container.contains(current) : false;

      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const handleMouseDown = (event) => {
      if (overlayRef?.current && event.target === overlayRef.current) {
        onDismiss?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [active, containerRef, overlayRef, onDismiss]);
}
