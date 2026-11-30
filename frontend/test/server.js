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

/**
 * Helper compartido: responde con el sobre estándar `{ status, data }` de la API.
 *
 * @param {unknown} data - Contenido del bloque `data`.
 * @param {number} [status=200] - Código HTTP de la respuesta.
 * @returns {Response} Respuesta JSON lista para el handler de MSW.
 */
export const envelope = (data, status = 200) =>
  HttpResponse.json({ status: 'success', data }, { status });
