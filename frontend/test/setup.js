import '@testing-library/jest-dom/vitest';
import { afterEach, afterAll, beforeAll, vi } from 'vitest';
import { server } from './server.js';

/**
 * Configuración global de Vitest (jsdom):
 * - matchers de jest-dom para Testing Library;
 * - servidor MSW para interceptar las peticiones de los tests;
 * - `window.scrollTo` sustituido: jsdom no lo implementa y solo emitiría
 *   «Not implemented» en consola (los layouts lo usan para restaurar scroll).
 */

beforeAll(() => {
  window.scrollTo = vi.fn();
});
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
