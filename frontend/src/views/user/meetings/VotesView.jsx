import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import CalendarIcon from "../../../assets/calendar.svg?react";
import ClockIcon from "../../../assets/clock.svg?react";
import GroupsIcon from "../../../assets/groups.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useVotesOverview } from "../../../hooks/useVotesOverview.js";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import {
  formatDate,
  formatTime,
  getVoteStatusLabel,
} from "../../../utils/formatters.js";
import styles from "./VotesView.module.css";

/** Estados admitidos como filtro en la URL (lista blanca del backend). */
const VOTE_STATES = Object.freeze(["DRAFT", "OPEN", "CLOSED"]);

/**
 * Segmentos del filtro de estado (mockup `votaciones.html`:
 * control segmentado con el activo en azul sólido). El valor vive
 * en la URL (`status`); el filtrado es en cliente porque el
 * agregado ya trae todas las votaciones.
 */
const STATUS_FILTERS = Object.freeze([
  { value: "", label: "Todas" },
  { value: "DRAFT", label: "Borradores" },
  { value: "OPEN", label: "Abiertas" },
  { value: "CLOSED", label: "Cerradas" },
]);

/** Estado → clase del badge de la tarjeta (colores del mockup). */
const STATUS_CLASS = Object.freeze({
  DRAFT: "draft",
  OPEN: "open",
  CLOSED: "closed",
});

/**
 * Todas las votaciones de la comunidad (`/votes`).
 *
 * Réplica del mockup `examples/votaciones.html`: cabecera con
 * antetítulo y `h1`, fila de sección con píldora de recuento y
 * control segmentado de estado, y rejilla de tarjetas (chip de la
 * junta, badge de estado con punto, título, descripción, fechas
 * de apertura/cierre y «Ver detalles →» al detalle de la votación).
 *
 * Datos: el backend no expone un listado global, así que el hook
 * `useVotesOverview` agrega las juntas de la comunidad y sus
 * votaciones (`GET /meetings/communities/:id` +
 * `GET /votes/meetings/:id`). El botón «Crear votación» del
 * mockup se omite: `POST /votes/meetings/:meetingId` exige junta
 * y no existe formulario de creación en el MVP.
 *
 * @returns {JSX.Element} Listado con un único `h1`.
 */
export default function VotesView() {
  useDocumentTitle("Todas las votaciones");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const { items, loading, error, refetch } = useVotesOverview(communityId);

  const [searchParams, setSearchParams] = useSearchParams();
  // Lista blanca: un valor manipulado en la URL se ignora.
  const rawStatus = searchParams.get("status") ?? "";
  const status = VOTE_STATES.includes(rawStatus) ? rawStatus : "";

  /** Escribe en la URL conservando el resto de parámetros. */
  const selectFilter = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("status", value);
    else next.delete("status");
    setSearchParams(next);
  };

  const filtered = useMemo(
    () => (items ?? []).filter((vote) => !status || vote.status === status),
    [items, status],
  );

  const header = (
    <header className={styles.header}>
      <p className={styles.kicker}>Gobernanza y participación</p>
      <h1 id="votes-title" className={styles.title}>
        Todas las Votaciones
      </h1>
    </header>
  );

  if (!communityId) {
    return (
      <section className={styles.view} aria-labelledby="votes-title">
        {header}
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para ver las votaciones.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="votes-title">
      {header}

      {/* Fila de sección: título + recuento | filtro segmentado */}
      <div className={styles["filter-row"]}>
        <div className={styles["filter-heading"]}>
          <h2 className={styles["section-title"]}>Listado de votaciones</h2>
          <span className={styles.chip}>
            {`${filtered.length} ${filtered.length === 1 ? "votación" : "votaciones"}`}
          </span>
        </div>
        <div
          className={styles.filters}
          role="group"
          aria-label="Filtrar por estado"
        >
          {STATUS_FILTERS.map((filter) => {
            const pressed = status === filter.value;
            return (
              <button
                key={filter.value || "all"}
                type="button"
                className={`${styles["filter-btn"]} ${
                  pressed ? styles["filter--active"] : ""
                }`}
                aria-pressed={pressed}
                onClick={() => selectFilter(filter.value)}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      <AsyncState
        loading={loading}
        error={error}
        data={items === null ? null : { list: items }}
        onRetry={refetch}
        isEmpty={(payload) => !payload?.list?.length}
        empty={
          <EmptyState title="Sin votaciones">
            Cuando el presidente abra una votación en una junta, aparecerá
            aquí.
          </EmptyState>
        }
      >
        {() =>
          filtered.length ? (
            <div className={styles.grid}>
              {filtered.map((vote) => {
                const statusClass =
                  STATUS_CLASS[vote.status] ?? "closed";
                const hasWindow = Boolean(vote.opens_at || vote.closes_at);
                return (
                  <article key={vote.id_vote} className={styles.card}>
                    <div className={styles["card-top"]}>
                      <span className={styles["meeting-chip"]}>
                        <GroupsIcon aria-hidden="true" />
                        {vote.meetingTitle}
                      </span>
                      <span
                        className={`${styles.badge} ${
                          styles[`badge--${statusClass}`]
                        }`}
                      >
                        <span className={styles["badge-dot"]} aria-hidden="true" />
                        {getVoteStatusLabel(vote.status)}
                      </span>
                    </div>

                    <h3 className={styles["vote-title"]}>{vote.title}</h3>
                    {vote.description ? (
                      <p className={styles["vote-desc"]}>{vote.description}</p>
                    ) : null}

                    <div className={styles["card-foot"]}>
                      <div className={styles.times}>
                        {hasWindow ? (
                          <>
                            {vote.opens_at ? (
                              <span className={`${styles.time} ${styles["time--open"]}`}>
                                <ClockIcon aria-hidden="true" />
                                {`Apertura: ${formatDate(vote.opens_at)} · ${formatTime(vote.opens_at)}h`}
                              </span>
                            ) : null}
                            {vote.closes_at ? (
                              <span className={`${styles.time} ${styles["time--close"]}`}>
                                <CalendarIcon aria-hidden="true" />
                                {`Cierre: ${formatDate(vote.closes_at)} · ${formatTime(vote.closes_at)}h`}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className={styles.time}>
                            Fechas de apertura sin publicar
                          </span>
                        )}
                      </div>
                      <Link
                        className={styles["detail-btn"]}
                        to={`/meetings/${vote.meetingId}/votes/${vote.id_vote}`}
                      >
                        Ver detalles →
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState title="Sin votaciones con este estado">
              Prueba con otro filtro o vuelve a «Todas».
            </EmptyState>
          )
        }
      </AsyncState>
    </section>
  );
}
