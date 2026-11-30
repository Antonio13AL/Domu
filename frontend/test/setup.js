import '@testing-library/jest-dom/vitest';
import { afterEach, afterAll, beforeAll } from 'vitest';
import { server } from './server.js';

/**
 * Configuración global de Vitest (jsdom):
 * - matchers de jest-dom para Testing Library;
 * - servidor MSW para interceptar las peticiones de los tests.
 */

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
