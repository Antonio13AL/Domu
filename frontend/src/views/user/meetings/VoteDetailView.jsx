import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { castVote, getVote, getVoteResults } from "../../../api/votesApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import Card from "../../../components/ui/Card.jsx";
import ProgressBar from "../../../components/ui/ProgressBar.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  formatDateTime,
  getVoteOptionLabel,
  getVoteStatusLabel,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import styles from "./VoteDetailView.module.css";

/** Variante semántica del `Badge` por estado de votación. */
const STATUS_VARIANTS = Object.freeze({
  DRAFT: "neutral",
  OPEN: "info",
  CLOSED: "success",
});

/** Variante de color del `ProgressBar` por opción de voto. */
const OPTION_VARIANTS = Object.freeze({
  AGREE: "success",
  DISAGREE: "danger",
  NULL: "primary",
});

/** Orden de las opciones en el recuento de resultados. */
const TALLY_OPTIONS = Object.freeze(["AGREE", "DISAGREE", "NULL"]);

/**
 * Detalle de una votación (`/meetings/:meetingId/votes/:voteId`).
 *
 * Tres reglas del cliente, alineadas con el backend:
 *
 * - Voto único: el formulario solo se pinta para `NEIGHBOR` con la
 *   votación `OPEN` y sin voto registrado en la sesión; mientras el
 *   `POST` está en vuelo los botones están deshabilitados **y**
 *   `handleCast` ignora las pulsaciones repetidas (bloqueo de doble
 *   envío en dos capas; la clave única del backend es la garantía
 *   final).
 * - Voto duplicado (`409`) `ApiError.code === 'CONFLICT'` → el
 *   mensaje del backend en un `Alert` `role="alert"` y el formulario
 *   desaparece (reintentar no puede tener éxito: ya votó, o la
 *   votación no está en ventana). Otros errores (red) sí dejan los
 *   botones para reintentar.
 * - Estado visible: tras un `PUT` exitoso la respuesta se guarda
 *   en estado local y sustituye al formulario con `Alert` `role="status"`
 *   (la etiqueta de la opción y el momento). No existe un `GET` de
 *   «mi respuesta»: tras recargar no puede mostrarse el voto previo,
 *   y el segundo intento cae en el `409` descrito arriba (gap del
 *   backend, igual que en la asistencia).
 *
 * El `h1` (título de la votación, con «Detalle de votación» mientras
 * carga) vive fuera de `AsyncState`, igual que en el detalle de junta.
 *
 * @returns {JSX.Element} Detalle con un único `h1`.
 */
export default function VoteDetailView() {
  const { voteId } = useParams();
  const { role } = useAuth();
  const isNeighbor = role === ROLES.NEIGHBOR;

  const fetchVote = useCallback(
    (options) => getVote(voteId, options),
    [voteId],
  );
  const detail = useApi(fetchVote, { immediate: false });
  const { execute: executeVote } = detail;

  const fetchCast = useCallback(
    (options, voteOption) => castVote(voteId, voteOption, options),
    [voteId],
  );
  const cast = useApi(fetchCast, { immediate: false });

  const fetchResults = useCallback(
    (options) => getVoteResults(voteId, options),
    [voteId],
  );
  const results = useApi(fetchResults, { immediate: false });
  const { execute: executeResults } = results;

  /** Respuesta registrada por el usuario en esta sesión. */
  const [myVote, setMyVote] = useState(null);

  useEffect(() => {
    executeVote();
  }, [voteId, executeVote]);

  const vote = detail.data?.vote ?? null;
  useDocumentTitle(vote?.title ?? "Votación");

  // Resultados: el backend solo permite consultarlos al vecino con la
  // votación `CLOSED`; la presidencia, en cualquier estado. El cliente
  // repite la regla para no disparar un `403` evitable.
  useEffect(() => {
    if (!vote) return;
    if (!isNeighbor || vote.status === "CLOSED") {
      executeResults();
    }
  }, [vote, isNeighbor, executeResults]);

  /** Emite el voto ignorando pulsaciones repetidas (doble envío). */
  async function handleCast(voteOption) {
    if (cast.loading) return;
    const result = await cast.execute(voteOption);
    if (result) {
      setMyVote(result.response);
    }
  }

  // Ventana de votación en español (las fechas vienen como timestamp).
  const windowText = vote
    ? vote.opens_at && vote.closes_at
      ? `Del ${formatDateTime(vote.opens_at)} al ${formatDateTime(vote.closes_at)}`
      : vote.closes_at
        ? `Hasta ${formatDateTime(vote.closes_at)}`
        : vote.opens_at
          ? `Desde ${formatDateTime(vote.opens_at)}`
          : null
    : null;

  // `409` = imposible tener éxito reintentando (duplicado o ventana).
  const blockedByConflict = cast.error?.code === "CONFLICT";
  const hasVoted = Boolean(myVote);
  const showForm =
    isNeighbor && vote?.status === "OPEN" && !hasVoted && !blockedByConflict;
  // Misma regla que el backend para consultar resultados evitando el 103.
  const showResults = Boolean(vote) && (!isNeighbor || vote.status === "CLOSED");

  /** Motivo por el que no hay formulario (sin Alert propio). */
  let blockedNote = null;
  if (vote && !hasVoted && !blockedByConflict) {
    if (!isNeighbor) {
      blockedNote = "Solo los vecinos pueden emitir voto en esta votación.";
    } else if (vote.status === "DRAFT") {
      blockedNote = "La votación aún no está abierta.";
    } else if (vote.status === "CLOSED") {
      blockedNote = "La votación está cerrada; ya no se aceptan votos.";
    }
  }

  return (
    <section className={styles.view} aria-labelledby="vote-title">
      <header className={styles.header}>
        <h1 id="vote-title" className={styles.title}>
          {vote?.title ?? "Detalle de votación"}
        </h1>
        {vote ? (
          <div className={styles.meta}>
            <Badge variant={STATUS_VARIANTS[vote.status] ?? "neutral"}>
              {getVoteStatusLabel(vote.status)}
            </Badge>
            {windowText ? <span className={styles.when}>{windowText}</span> : null}
          </div>
        ) : null}
      </header>

      <AsyncState
        loading={detail.loading}
        error={detail.error}
        data={detail.data}
        onRetry={detail.refetch}
      >
        {(payload) => {
          const current = payload.vote;
          return (
            <>
              {current.description ? (
                <Card title="Descripción" titleAs="h2">
                  <p className={styles.text}>{current.description}</p>
                </Card>
              ) : null}

              <Card title="Emite tu voto" titleAs="h2">
                {cast.error ? (
                  <Alert variant="danger" title="No se pudo registrar el voto">
                    {cast.error.message}
                  </Alert>
                ) : null}
                {myVote ? (
                  <Alert variant="success" title="Voto registrado">
                    {getVoteOptionLabel(myVote.vote_option)}
                    {myVote.created_at
                      ? ` · ${formatDateTime(myVote.created_at)}`
                      : ""}
                  </Alert>
                ) : null}

                {showForm ? (
                  <div className={styles.options}>
                    <p id="vote-question" className={styles["options-label"]}>
                      ¿Qué opción apoyas?
                    </p>
                    {/* Grupo con nombre accesible: los lectores de
                        pantalla anuncian el contexto antes de cada
                        opción (WCAG 1.3.1 / 4.1.2). */}
                    <div
                      className={styles["option-actions"]}
                      role="group"
                      aria-labelledby="vote-question"
                    >
                      <Button
                        variant="success"
                        disabled={cast.loading}
                        onClick={() => handleCast("AGREE")}
                      >
                        A favor
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={cast.loading}
                        onClick={() => handleCast("DISAGREE")}
                      >
                        En contra
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={cast.loading}
                        onClick={() => handleCast("NULL")}
                      >
                        En blanco
                      </Button>
                    </div>
                  </div>
                ) : null}

                {blockedNote ? (
                  <p className={styles.muted}>{blockedNote}</p>
                ) : null}

                {/* Sin resultados visibles: se publican al cerrar. */}
                {!showResults && vote && !blockedNote ? (
                  <p className={styles.muted}>
                    Los resultados se publican cuando la votación se cierra.
                  </p>
                ) : null}
              </Card>

              {/* Recuento por opción: barra segmentada + desglose. */}
              {showResults ? (
                <Card title="Resultados" titleAs="h2">
                  <AsyncState
                    loading={results.loading}
                    error={results.error}
                    data={results.data}
                    onRetry={results.refetch}
                  >
                    {(payload) => {
                      const tally = payload.results ?? {};
                      const total = payload.total_responses ?? 0;
                      const share = (count) =>
                        total > 0 ? Math.round((count / total) * 100) : 0;
                      return (
                        <>
                          <ProgressBar
                            segments={TALLY_OPTIONS.map((option) => ({
                              value: share(tally[option] ?? 0),
                              variant: OPTION_VARIANTS[option],
                            }))}
                            label={`Recuento de votos: ${total} respuestas`}
                          />
                          <ul className={styles.results}>
                            {TALLY_OPTIONS.map((option) => (
                              <li key={option} className={styles["result-row"]}>
                                <span>{getVoteOptionLabel(option)}</span>
                                <span className={styles["result-count"]}>
                                  {tally[option] ?? 0} ({share(tally[option] ?? 0)}
                                  %)
                                </span>
                              </li>
                            ))}
                          </ul>
                          <p className={styles.muted}>
                            {total > 0
                              ? `${total} respuestas registradas.`
                              : "Todavía no hay respuestas registradas."}
                          </p>
                        </>
                      );
                    }}
                  </AsyncState>
                </Card>
              ) : null}
            </>
          );
        }}
      </AsyncState>
    </section>
  );
}
