/**
 * Hook `useDocumentTitle`: título accesible de la página.
 *
 * Escribe `«Título · Domu»` en `document.title` mientras la vista esté
 * montada y restaura el título anterior al desmontar, para que la navegación
 * entre rutas no deje textos obsoletos en el historial del navegador.
 */
import { useEffect } from 'react';

/** Título base del sitio (coincide con `<title>` de `index.html`). */
const SITE_TITLE = 'Domu';

/**
 * Establece el título de la vista durante su montaje.
 *
 * @param {string} [title] - Título de la vista; vacío usa el título base.
 */
export function useDocumentTitle(title) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title ? `${title} · ${SITE_TITLE}` : SITE_TITLE;

    return () => {
      document.title = previousTitle;
    };
  }, [title]);
}

export default useDocumentTitle;
