/**
 * Hook `useDocumentTitle`: título accesible de la página.
 */
import { useEffect } from 'react';
import { useUiStore } from '../stores/uiStore.js';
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
    const previousViewTitle = useUiStore.getState().viewTitle;
    useUiStore.getState().setViewTitle(title ?? '');
    return () => {
      document.title = previousTitle;
      useUiStore.getState().setViewTitle(previousViewTitle);
    };
  }, [title]);
}
export default useDocumentTitle;
