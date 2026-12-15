import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createMeeting } from "../../../api/meetingsApi.js";
import ListIcon from "../../../assets/list.svg?react";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import { formatDate, formatTime } from "../../../utils/formatters.js";
import { validateMeetingForm } from "../../../utils/validators.js";
import styles from "./MeetingCreateView.module.css";

/** Longitud máxima del textarea de orden del día (espejo del backend). */
const AGENDA_MAX_LENGTH = 65535;

/**
 * Formulario de convocatoria de una junta (`/meetings/new`).
 *
 * Ruta reservada a `PRESIDENT` por `AllowedRoles` en el árbol de rutas;
 * la vista no vuelve a comprobar el rol (la guarda es la autoridad) pero
 * sí exige comunidad activa: sin ella no se pide nada al backend.
 *
 * Estructura del mockup `examples/juntanueva.html`: enlace de vuelta,
 * cabecera con antetítulo azul, tarjeta de formulario con secciones
 * separadas (título · fecha y horario · orden del día) y pie de
 * acciones sobre fondo slate; columna lateral con la tarjeta
 * «Resumen de la convocatoria» que refleja en vivo lo que se está
 * redactando (título, fecha, horario y estado local «Borrador») —
 * son datos del propio formulario, no del backend, que aún no ha
 * recibido nada.
 *
 * Validación en dos capas con el mismo texto que el backend:
 *
 * - Cliente (`validators.validateMeetingForm`): obligatoriedad y
 *   longitud del título, calendario real de la fecha, formato de horas
 *   y `final > inicio`. Se ejecuta antes de cualquier petición y sus
 *   mensajes se pintan en cada `FormField` (`aria-invalid` +
 *   `aria-describedby`).
 * - Servidor: los errores de `VALIDATION_ERROR` llegan en
 *   `error.details.errors` (lista de mensajes) y se muestran en un
 *   `Alert` `role="alert"`; el resto de fallos (403, red…) muestran
 *   `error.message`.
 *
 * `noValidate` en el `<form>` desactiva las burbujas nativas del
 * navegador para que el usuario vea siempre los mensajes en español
 * de esta vista. Tras el éxito se avisa con un toast (host global) y
 * se navega al listado.
 *
 * @returns {JSX.Element} Formulario con un único `h1`.
 */
export default function MeetingCreateView() {
  useDocumentTitle("Convocar junta");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);

  const [form, setForm] = useState({
    title: "",
    date: "",
    start_time: "",
    end_time: "",
    agenda: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});

  const fetchCreate = useCallback(
    (options, body) => createMeeting(communityId, body, options),
    [communityId],
  );
  const { execute, loading, error } = useApi(fetchCreate, {
    immediate: false,
  });

  /** Actualiza un campo y limpia su error al editar. */
  const setField = (key, value) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;

    const errors = validateMeetingForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    // `communityId` viaja por cierre en `fetchCreate`: `execute` solo
    // recibe el cuerpo (el contexto `{ signal }` lo prepende `useApi`).
    const result = await execute({
      date: form.date,
      start_time: form.start_time,
      end_time: form.end_time,
      title: form.title.trim(),
      agenda: form.agenda.trim(),
    });
    if (result) {
      showToast({ message: "Junta convocada correctamente", type: "success" });
      navigate("/meetings");
    }
  }

  // Errores del servidor: lista concreta de validación o mensaje genérico.
  const serverErrors =
    error?.code === "VALIDATION_ERROR" && Array.isArray(error?.details?.errors)
      ? error.details.errors
      : null;
  const requestError = error && !serverErrors ? error.message : null;

  // Resumen en vivo (mockup: tarjeta lateral): datos del propio
  // formulario, con guiones mientras siguen vacíos.
  const summaryTitle = form.title.trim() || "Sin título";
  const summaryDate = formatDate(form.date) || "—";
  const summarySchedule =
    form.start_time && form.end_time
      ? `${formatTime(form.start_time)} – ${formatTime(form.end_time)}`
      : "—";

  if (!communityId) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Convocar junta</h1>
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para convocar juntas.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="meeting-create-title">
      {/* Vuelta al listado (mockup: "← Volver a Juntas y Votos"). */}
      <div>
        <Link className={styles["back-link"]} to="/meetings">
          ← Volver a Juntas y Votos
        </Link>
      </div>

      <header className={styles.header}>
        <p className={styles.kicker}>Gobernanza y participación</p>
        <h1 id="meeting-create-title" className={styles.title}>
          Convocar junta
        </h1>
        <p className={styles.lead}>
          Programa una nueva junta de la comunidad con su fecha, horario y
          orden del día.
        </p>
      </header>

      {requestError ? (
        <Alert variant="danger" title="No se pudo convocar la junta">
          {requestError}
        </Alert>
      ) : null}
      {serverErrors ? (
        <Alert variant="danger" title="Revisa el formulario">
          <ul className={styles.errors}>
            {serverErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      {/* Rejilla del mockup (xl: 8 + 4): formulario + resumen. */}
      <div className={styles.grid}>
        <form className={styles["form-card"]} onSubmit={handleSubmit} noValidate>
          {/* Título de la reunión (mockup: sección con label). */}
          <div className={styles.section}>
            <FormField
              label="Título de la junta"
              error={fieldErrors.title}
              required
            >
              {(field) => (
                <Input
                  {...field}
                  value={form.title}
                  maxLength={200}
                  placeholder="Ej: Junta General Ordinaria 2025"
                  onChange={(event) => setField("title", event.target.value)}
                />
              )}
            </FormField>
          </div>

          {/* Fecha y Horario (mockup: h2 + rejilla de3 columnas). */}
          <div className={styles.section}>
            <div className={styles["section-head"]}>
              <h2 className={styles["section-title"]}>Fecha y Horario</h2>
            </div>
            <div className={styles["date-grid"]}>
              <FormField label="Fecha" error={fieldErrors.date} required>
                {(field) => (
                  <Input
                    {...field}
                    type="date"
                    value={form.date}
                    onChange={(event) => setField("date", event.target.value)}
                  />
                )}
              </FormField>
              <FormField
                label="Hora de inicio"
                error={fieldErrors.start_time}
                required
              >
                {(field) => (
                  <Input
                    {...field}
                    type="time"
                    value={form.start_time}
                    onChange={(event) =>
                      setField("start_time", event.target.value)
                    }
                  />
                )}
              </FormField>
              <FormField
                label="Hora de finalización"
                error={fieldErrors.end_time}
                required
              >
                {(field) => (
                  <Input
                    {...field}
                    type="time"
                    value={form.end_time}
                    onChange={(event) => setField("end_time", event.target.value)}
                  />
                )}
              </FormField>
            </div>
          </div>

          {/* Orden del Día (mockup: bloque con texto de ayuda). */}
          <div className={styles.section}>
            <FormField
              label="Orden del día"
              hint="Redacta los puntos que se tratarán durante la junta."
              error={fieldErrors.agenda}
            >
              {(field) => (
                <Textarea
                  {...field}
                  rows={7}
                  value={form.agenda}
                  maxLength={AGENDA_MAX_LENGTH}
                  placeholder={
                    "1. Lectura y aprobación del acta anterior...\n2. Aprobación de cuentas anuales y presupuesto..."
                  }
                  onChange={(event) => setField("agenda", event.target.value)}
                />
              )}
            </FormField>
          </div>

          {/* Pie de acciones (mockup: fondo slate, botones a la
              derecha: Cancelar outline + publicación azul). */}
          <div className={styles["form-footer"]}>
            <Button variant="secondary" onClick={() => navigate("/meetings")}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Convocando…" : "Convocar junta"}
            </Button>
          </div>
        </form>

        {/* Resumen de la convocatoria (mockup: tarjeta lateral con
            datos en vivo del formulario). */}
        <aside
          className={styles.summary}
          aria-labelledby="meeting-summary-title"
        >
          <div className={styles["summary-head"]}>
            <span className={styles["summary-icon"]} aria-hidden="true">
              <ListIcon />
            </span>
            <h2 id="meeting-summary-title" className={styles["summary-title"]}>
              Resumen de la convocatoria
            </h2>
          </div>
          <div className={styles["summary-stack"]}>
            <div className={styles["summary-box"]}>
              <span className={styles["summary-label"]}>Título</span>
              <span
                className={`${styles["summary-value"]} ${
                  form.title.trim() ? "" : styles["summary-value--empty"]
                }`}
              >
                {summaryTitle}
              </span>
            </div>
            <div className={styles["summary-grid"]}>
              <div className={styles["summary-box"]}>
                <span className={styles["summary-label"]}>Fecha</span>
                <span
                  className={`${styles["summary-value"]} ${
                    form.date ? "" : styles["summary-value--empty"]
                  }`}
                >
                  {summaryDate}
                </span>
              </div>
              <div className={styles["summary-box"]}>
                <span className={styles["summary-label"]}>Horario</span>
                <span
                  className={`${styles["summary-value"]} ${
                    form.start_time && form.end_time
                      ? ""
                      : styles["summary-value--empty"]
                  }`}
                >
                  {summarySchedule}
                </span>
              </div>
            </div>
            {/* Estado local del formulario: la junta todavía no se ha
                creado en el backend (tras publicar, será «Programada»). */}
            <div className={styles["summary-state"]}>
              <span className={styles["summary-state-label"]}>Estado</span>
              <span className={styles["summary-badge"]}>Borrador</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
