import { beforeEach, describe, expect, it } from 'vitest';
import { http } from 'msw';
import { envelope, server } from './server.js';
import { clearAuthContext } from '../src/api/client.js';
import {
  castVote,
  changeVoteStatus,
  createVote,
  getVote,
  getVoteResults,
  getVotes,
  updateVote,
} from '../src/api/votesApi.js';

/**
 * Tests del módulo `votesApi` (`/votes`): listado por reunión, detalle,
 * alta, edición, apertura/cierre, emisión del voto y resultados.
 */

/** Cancela el contexto de auth entre tests para aislar el estado global. */
beforeEach(() => {
  clearAuthContext();
});

describe('votesApi', () => {
  // Listado de votaciones de una reunión con sus filtros.
  it('getVotes reenvía query params a /votes/meetings/:id', async () => {
    server.use(
      http.get('*/api/v1/votes/meetings/5', ({ request: req }) => {
        // Query serializada: también cubre los valores por defecto de orden y sort.
        expect(new URL(req.url).searchParams.toString()).toBe(
          'page=1&limit=20&sort=created_at&order=desc',
        );
        return envelope({ votes: [], page: 1, limit: 20, total: 0, total_pages: 0 });
      }),
    );
    // El id de reunión entra en la ruta /votes/meetings/5, no en la query.
    const data = await getVotes(5, { page: 1, limit: 20, sort: 'created_at', order: 'desc' });
    expect(data.votes).toEqual([]);
  });

  // Alta con 201 y lectura del campo vote dentro de data.
  it('createVote envía el cuerpo a POST /votes/meetings/:id con 201', async () => {
    server.use(
      http.post('*/api/v1/votes/meetings/5', async ({ request: req }) => {
        // Contrato de alta: fechas en el formato datetime que acepta la base de datos.
        expect(await req.json()).toEqual({
          title: 'Renovación del ascensor',
          opens_at: '2026-12-10 18:00:00',
          closes_at: '2026-12-17 18:00:00',
        });
        // 201 con estado inicial DRAFT: la votación todavía no está abierta.
        return envelope({ vote: { id_vote: 11, status: 'DRAFT' } }, 201);
      }),
    );
    await expect(
      createVote(5, {
        title: 'Renovación del ascensor',
        opens_at: '2026-12-10 18:00:00',
        closes_at: '2026-12-17 18:00:00',
      }),
    ).resolves.toEqual({ vote: { id_vote: 11, status: 'DRAFT' } });
  });

  // Detalle, edición y cierre sobre /votes/:id.
  it('getVote, updateVote y changeVoteStatus apuntan al recurso correcto', async () => {
    // Tres rutas distintas bajo /votes/11: detalle, edición y ciclo de vida.
    server.use(
      http.get('*/api/v1/votes/11', () => envelope({ vote: { id_vote: 11 } })),
      http.patch('*/api/v1/votes/11', async ({ request: req }) => {
        expect(await req.json()).toEqual({ description: 'Propuesta ampliada.' });
        return envelope({ vote: { id_vote: 11, description: 'Propuesta ampliada.' } });
      }),
      http.patch('*/api/v1/votes/11/status', async ({ request: req }) => {
        // Abrir/cerrar tiene endpoint propio (/status), separado de la edición del contenido.
        expect(await req.json()).toEqual({ status: 'OPEN' });
        return envelope({ vote: { id_vote: 11, status: 'OPEN' } });
      }),
    );
    await expect(getVote(11)).resolves.toEqual({ vote: { id_vote: 11 } });
    await expect(updateVote(11, { description: 'Propuesta ampliada.' })).resolves.toEqual({
      vote: { id_vote: 11, description: 'Propuesta ampliada.' },
    });
    await expect(changeVoteStatus(11, 'OPEN')).resolves.toEqual({
      vote: { id_vote: 11, status: 'OPEN' },
    });
  });

  // El voto se envía como { vote_option } en el cuerpo de la petición.
  it('castVote envía { vote_option } a POST /votes/:id/responses con 201', async () => {
    server.use(
      http.post('*/api/v1/votes/11/responses', async ({ request: req }) => {
        // Solo viaja la opción elegida: quién vota lo resuelve el backend con el token.
        expect(await req.json()).toEqual({ vote_option: 'AGREE' });
        return envelope({ response: { id_vote: 11, id_user: 7, vote_option: 'AGREE' } }, 201);
      }),
    );
    // La respuesta identifica el voto emitido, incluido el id_user.
    await expect(castVote(11, 'AGREE')).resolves.toEqual({
      response: { id_vote: 11, id_user: 7, vote_option: 'AGREE' },
    });
  });

  // Resultados: recuento por opción más el total de votos emitidos.
  it('getVoteResults devuelve recuento por opción y total', async () => {
    server.use(
      http.get('*/api/v1/votes/11/results', () =>
        envelope({
          vote: { id_vote: 11, status: 'CLOSED' },
          // Recuento por opción y total en la misma respuesta, como el backend.
          results: { AGREE: 8, DISAGREE: 2, NULL: 1 },
          total_responses: 11,
        }),
      ),
    );
    // Se exige la estructura completa: el panel necesita total_responses para el quórum.
    await expect(getVoteResults(11)).resolves.toEqual({
      vote: { id_vote: 11, status: 'CLOSED' },
      results: { AGREE: 8, DISAGREE: 2, NULL: 1 },
      total_responses: 11,
    });
  });
});
