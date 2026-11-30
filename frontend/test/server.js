import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

/**
 * Servidor MSW compartido por la suite unitaria.
 * Los tests declaran sus handlers con `server.use(...)`; aquí solo viven los
 * endpoints por defecto para que las peticiones no previstas fallen ruidoso.
 */
export const server = setupServer(
  http.get('*/api/v1/health', () =>
    HttpResponse.json({ status: 'success', data: { ok: true } })
  )
);
