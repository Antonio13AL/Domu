import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import CalendarIcon from "../../../assets/calendar.svg?react";
import ChevronIcon from "../../../assets/chevron_right.svg?react";
import ClockIcon from "../../../assets/clock.svg?react";
import GroupsIcon from "../../../assets/groups.svg?react";
import PlusIcon from "../../../assets/plus.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Card from "../../../components/ui/Card.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import SortControl from "../../../components/ui/SortControl.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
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
  toLocalVote,
  todayIso,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import styles from "./VotesView.module.css";

/** Estados admitidos como filtro en la URL (lista blanca del backend). */
const VOTE_STATES = Object.freeze(["DRAFT", "OPEN", "CLOSED"]);

/** Días de la semana del calendario (lunes primero, convención ES). */
const WEEKDAYS = Object.freeze([
  { short: "L", full: "Lunes" },
  { short: "M", full: "Martes" },
  { short: "X", full: "Miércoles" },
  { short: "J", full: "Jueves" },
  { short: "V", full: "Viernes" },
  { short: "S", full: "Sábado" },
  { short: "D", full: "Domingo" },
]);

/**
 * Segmentos del filtro de estado.
 */
const STATUS_FILTERS = Object.freeze([
  { value: "", label: "Todas" },
  { value: "DRAFT", label: "Borradores" },
  { value: "OPEN", label: "Abiertas" },
  { value: "CLOSED", label: "Cerradas" },
]);

/** Estado → clase del badge de la tarjeta (colores). */
const STATUS_CLASS = Object.freeze({
  DRAFT: "draft",
  OPEN: "open",
  CLOSED: "closed",
});

/** Criterios de ordenación (el agregado es local: se ordena en cliente). */
const SORT_PRESETS = Object.freeze([
  { value: "opens", label: "Fecha", field: "opens_at", defaultOrder: "asc" },
  {
    value: "recent",
    label: "Más recientes",
    field: "created_at",
    defaultOrder: "desc",
  },
  {
    value: "closes",
    label: "Fecha y hora de finalización",
    field: "closes_at",
    defaultOrder: "asc",
  },
]);

/** Lista blanca de criterios admitidos en la URL. */
const SORT_VALUES = Object.freeze(SORT_PRESETS.map((preset) => preset.value));

/**
 * Calendario mensual que marca las franjas de apertura de las votaciones:
 *
 * @param {Object} props
 * @param {object[]} props.votes - Votaciones en hora local con `opens_at`/`closes_at`.
 * @returns {JSX.Element} Panel de calendario con navegación de meses.
 */
function VoteCalendar({ votes }) {
  const [monthOffset, setMonthOffset] = useState(0);
  const today = todayIso();

  /** Franjas en fecha local (`YYYY-MM-DD`) de las votaciones con ventana. */
  const ranges = useMemo(
    () =>
      votes
        .filter((vote) => vote.opens_at && vote.closes_at)
        .map((vote) => ({
          start: vote.opens_at.slice(0, 10),
          end: vote.closes_at.slice(0, 10),
          status: vote.status,
          title: vote.title,
        })),
    [votes],
  );

  const first = new Date();
  first.setDate(1);
  first.setMonth(first.getMonth() + monthOffset);
  const year = first.getFullYear();
  const month = first.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Lunes primero: `getDay()` (0=domingo) se desplaza al inicio en lunes.
  const leading = (first.getDay() + 6) % 7;
  const monthLabel = new Intl.DateTimeFormat("es-ES", {
    month: "long",
    year: "numeric",
  }).format(first);

  /** Etiquetas de franja para una fecha (`YYYY-MM-DD`) o `null` si no hay. */
  const dayInfo = (iso) => {
    const covering = ranges.filter(
      (range) => range.start <= iso && iso <= range.end,
    );
    if (!covering.length) return null;
    return {
      isStart: covering.some((range) => range.start === iso),
      isEnd: covering.some((range) => range.end === iso),
      // Prioridad de tono: abierta > cerrada > programada.
      tone: covering.some((range) => range.status === "OPEN")
        ? "open"
        : covering.some((range) => range.status === "CLOSED")
          ? "closed"
          : "draft",
      label: covering.map((range) => range.title).join(" · "),
    };
  };

  /** Celdas del mes: `null` en el relleno de la primera semana. */
  const cells = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ day, iso, info: dayInfo(iso) });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <>
      <div className={styles["cal-toolbar"]}>
        <button
          type="button"
          className={styles["cal-nav"]}
          aria-label="Mes anterior"
          onClick={() => setMonthOffset((value) => value - 1)}
        >
          <ChevronIcon
            className={`${styles["cal-nav-icon"]} ${styles["cal-nav-icon--prev"]}`}
            aria-hidden="true"
          />
        </button>
        <span className={styles["cal-month"]} aria-live="polite">
          {monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}
        </span>
        <button
          type="button"
          className={styles["cal-nav"]}
          aria-label="Mes siguiente"
          onClick={() => setMonthOffset((value) => value + 1)}
        >
          <ChevronIcon className={styles["cal-nav-icon"]} aria-hidden="true" />
        </button>
      </div>
      <table className={styles["cal-grid"]}>
        <caption className="sr-only">
          {`Franjas de votación de ${monthLabel}`}
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((day) => (
              <th
                key={day.full}
                scope="col"
                abbr={day.full}
                className={styles["cal-head"]}
              >
                {day.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, index) => (
            <tr key={`semana-${index}`}>
              {week.map((cell, cellIndex) =>
                cell ? (
                  <td
                    key={cell.iso}
                    className={[
                      styles["cal-day"],
                      cell.info ? styles[`cal-day--${cell.info.tone}`] : null,
                      cell.info?.isStart ? styles["cal-day--start"] : null,
                      cell.info?.isEnd ? styles["cal-day--end"] : null,
                      cell.iso === today ? styles["cal-day--today"] : null,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    title={cell.info?.label}
                  >
                    <span className={styles["day-num"]}>{cell.day}</span>
                    {cell.info?.isStart ? (
                      <span
                        className={`${styles["cal-tag"]} ${styles["cal-tag--start"]}`}
                      >
                        Inicio
                      </span>
                    ) : null}
                    {cell.info?.isEnd ? (
                      <span
                        className={`${styles["cal-tag"]} ${styles["cal-tag--end"]}`}
                      >
                        Fin
                      </span>
                    ) : null}
                    {cell.info ? (
                      <span className="sr-only">{`, ${cell.info.label}`}</span>
                    ) : null}
                  </td>
                ) : (
                  <td
                    key={`vacia-${cellIndex}`}
                    className={styles["cal-empty"]}
                    aria-hidden="true"
                  />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className={styles["cal-legend"]}>
        <li>
          <span
            className={`${styles["cal-swatch"]} ${styles["cal-swatch--open"]}`}
            aria-hidden="true"
          />
          Abierta
        </li>
        <li>
          <span
            className={`${styles["cal-swatch"]} ${styles["cal-swatch--closed"]}`}
            aria-hidden="true"
          />
          Cerrada
        </li>
        <li>
          <span
            className={`${styles["cal-swatch"]} ${styles["cal-swatch--draft"]}`}
            aria-hidden="true"
          />
          Programada
        </li>
      </ul>
    </>
  );
}

/**
 * Todas las votaciones de la comunidad (`/votes`).
 *
 * @returns {JSX.Element} Listado con un único `h1`.
 */
export default function VotesView() {
  useDocumentTitle("Votaciones");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  // Alta de votaciones: solo presidencia (render condicional).
  const { role } = useAuth();
  const canCreate = role === ROLES.PRESIDENT;
  const { items, loading, error, refetch } = useVotesOverview(communityId);

  const [searchParams, setSearchParams] = useSearchParams();
  // Lista blanca: un valor manipulado en la URL se ignora.
  const rawStatus = searchParams.get("status") ?? "";
  const status = VOTE_STATES.includes(rawStatus) ? rawStatus : "";
  // Orden (lista blanca en la URL): criterio + dirección.
  const rawSort = searchParams.get("sort") ?? "";
  const sortValue = SORT_VALUES.includes(rawSort)
    ? rawSort
    : SORT_PRESETS[0].value;
  const preset =
    SORT_PRESETS.find((item) => item.value === sortValue) ?? SORT_PRESETS[0];
  const rawOrder = searchParams.get("order") ?? "";
  const effectiveOrder =
    rawOrder === "asc" || rawOrder === "desc" ? rawOrder : preset.defaultOrder;

  /** Escribe en la URL conservando el resto de parámetros. */
  const selectFilter = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("status", value);
    else next.delete("status");
    setSearchParams(next);
  };

  /** Cambia el orden (criterio o dirección) sin tocar el filtro de estado. */
  const selectSort = (nextSort, nextOrder) => {
    const next = new URLSearchParams(searchParams);
    next.set("sort", nextSort);
    next.set("order", nextOrder);
    setSearchParams(next);
  };

  // Estándar de fechas: las ventanas llegan en UTC y se leen en hora local.
  const localItems = useMemo(() => (items ?? []).map(toLocalVote), [items]);
  const filtered = useMemo(
    () => localItems.filter((vote) => !status || vote.status === status),
    [localItems, status],
  );
  /** Lista filtrada ya ordenada; los valores ausentes (sin ventana) van al final. */
  const sorted = useMemo(() => {
    const key = preset.field;
    const direction = effectiveOrder === "desc" ? -1 : 1;
    return [...filtered].sort((left, right) => {
      const a = left[key];
      const b = right[key];
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      if (a === b) return 0;
      return (a < b ? -1 : 1) * direction;
    });
  }, [filtered, preset.field, effectiveOrder]);
  /** Votaciones con ventana para el calendario (visión general, sin filtro). */
  const calendarVotes = useMemo(
    () => localItems.filter((vote) => vote.opens_at && vote.closes_at),
    [localItems],
  );

  const header = (
    <header className={styles.header}>
      <div className={styles["header-text"]}>
        <p className={styles.kicker}>Gobernanza y participación</p>
        <h1 id="votes-title" className={styles.title}>
          Todas las Votaciones
        </h1>
      </div>
      {canCreate ? (
        <Link className={styles["new-vote"]} to="/votes/new">
          <PlusIcon />
          Nueva votación
        </Link>
      ) : null}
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
        <div className={styles["filter-tools"]}>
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
          {/* Orden del listado (criterio + inversión). */}
          <SortControl
            id="votes-sort"
            options={SORT_PRESETS}
            value={sortValue}
            order={effectiveOrder}
            onChange={selectSort}
          />
        </div>
      </div>

      {/* Dos columnas: listado (izquierda) + calendario de franjas (derecha). */}
      <div className={styles.layout}>
        <div className={styles["list-col"]}>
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
            sorted.length ? (
              <div className={styles.grid}>
                {sorted.map((vote) => {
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
        </div>
        <aside className={styles["cal-col"]}>
          <Card titleAs="h3" title="Calendario de votaciones">
            <VoteCalendar votes={calendarVotes} />
          </Card>
        </aside>
      </div>
    </section>
  );
}
