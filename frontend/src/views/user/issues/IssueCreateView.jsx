import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isApiError } from "../../../api/client.js";
import { createIssue } from "../../../api/issuesApi.js";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  ISSUE_MAX_DESCRIPTION as MAX_DESCRIPTION,
  ISSUE_MAX_TITLE as MAX_TITLE,
  validateIssueForm,
} from "../../../utils/validators.js";
import styles from "./IssueCreateView.module.css";
import ArrowLeftIcon from "../../../assets/issues/arrow_left.svg?react";
import ArrowRightIcon from "../../../assets/issues/arrow_right.svg?react";
import PlumbingIcon from "../../../assets/issues/plumbing.svg?react";
import BulbIcon from "../../../assets/issues/bulb.svg?react";
import ElevatorIcon from "../../../assets/issues/elevator.svg?react";
import SprayIcon from "../../../assets/issues/spray.svg?react";
import ShieldIcon from "../../../assets/issues/shield.svg?react";
import DotsIcon from "../../../assets/issues/dots.svg?react";
import CameraIcon from "../../../assets/issues/camera.svg?react";
import ShieldCheckIcon from "../../../assets/issues/shield_check.svg?react";
import WarningIcon from "../../../assets/issues/alert.svg?react";
import PhoneIcon from "../../../assets/issues/phone.svg?react";

/** Máximo por campo de ubicación (el backend admite 100 en total). */
const MAX_LOCATION = 45;

/** Teléfono de urgencias del panel de contactos de emergencia. */
const EMERGENCY_PHONE = "900000000";

/** Categorías del enum con su icono (referencia `incidenciasnueva.html`). */
const CATEGORIES = [
  { value: "PLUMBING", label: "Fontanería", icon: "plumbing" },
  { value: "ELECTRICAL", label: "Electricidad", icon: "bulb" },
  { value: "ELEVATOR", label: "Ascensor", icon: "elevator" },
  { value: "CLEANING", label: "Limpieza", icon: "spray" },
  { value: "SECURITY", label: "Seguridad", icon: "shield" },
  { value: "OTHER", label: "Otro", icon: "dots" },
];

/** Prioridades con su punto de color y su descripción corta. */
const PRIORITIES = [
  {
    value: "LOW",
    label: "Baja",
    hint: "Mantenimiento rutinario",
    tone: "low",
  },
  {
    value: "MEDIUM",
    label: "Media",
    hint: "Afecta uso habitual",
    tone: "medium",
  },
  { value: "HIGH", label: "Alta", hint: "Riesgo o bloqueo", tone: "high" },
  {
    value: "URGENT",
    label: "Urgente",
    hint: "Parada total o emergencia",
    tone: "urgent",
  },
];

/** Etapas del proceso que verá el vecino tras enviar (guía lateral). */
const TRACE_STEPS = [
  {
    title: "Validación por Administración",
    text: "Revisión del alcance y de la cobertura antes de asignar.",
    tone: "blue",
  },
  {
    title: "Asignación de proveedor homologado",
    text: "El presidente asigna al técnico según categoría y urgencia.",
    tone: "blue",
  },
  {
    title: "Seguimiento en vivo",
    text: "Estado, comunicaciones y cierre desde la ficha de la incidencia.",
    tone: "emerald",
  },
];















/** Icono de cada categoría. */
const CATEGORY_ICONS = {
  plumbing: PlumbingIcon,
  bulb: BulbIcon,
  elevator: ElevatorIcon,
  spray: SprayIcon,
  shield: ShieldIcon,
  dots: DotsIcon,
};

/**
 * Formulario de alta de incidencia (`/issues/new`).
 *
 * @returns {JSX.Element} Formulario de creación con un único `h1`.
 */
export default function IssueCreateView() {
  useDocumentTitle("Reportar incidencia");

  const navigate = useNavigate();
  const membership = useCommunityStore(selectMembership);
  const showToast = useUiStore((state) => state.showToast);
  const communityId = membership?.id_community ?? null;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [zone, setZone] = useState("");
  const [detail, setDetail] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const clientErrors = validateIssueForm({ title, description });
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;

    // Los dos campos de ubicación viajan como un único texto.
    const location = [zone.trim(), detail.trim()]
      .filter(Boolean)
      .join(" / ");

    setSubmitting(true);
    try {
      const { issue } = await createIssue(communityId, {
        title: title.trim(),
        description: description.trim(),
        category: category || null,
        priority,
        location: location || undefined,
      });
      showToast({
        message: `Incidencia #${issue.id_issue} creada`,
        type: "success",
      });
      navigate("/issues");
    } catch (error) {
      // El mensaje ya viene en español desde el contrato de la API; si nombra un campo conocido, también se marca inline.
      const message = isApiError(error)
        ? error.message
        : "No se pudo crear la incidencia.";
      setFormError(message);
      const field = isApiError(error) ? error.details?.field : undefined;
      if (field && Object.hasOwn({ title: true, description: true }, field)) {
        setErrors((previous) => ({ ...previous, [field]: message }));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!communityId) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Reportar Nueva Incidencia</h1>
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para reportar incidencias.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="issue-create-title">
      <header className={styles.header}>
        <Link className={styles.back} to="/issues">
          <ArrowLeftIcon width={16} height={16} />
          Volver a Incidencias
        </Link>
        <h1 id="issue-create-title" className={styles.title}>
          Reportar Nueva Incidencia
        </h1>
        <p className={styles.lead}>
          Describe la avería o anomalía detectada para asignar un proveedor
          técnico y activar el seguimiento en tiempo real.
        </p>
      </header>

      <div className={styles.grid}>
        {/* Columna izquierda: formulario (~65 %) */}
        <form
          className={styles.formCard}
          noValidate
          aria-busy={submitting}
          onSubmit={handleSubmit}
        >
          {formError ? (
            <Alert variant="danger" role="alert">
              {formError}
            </Alert>
          ) : null}

          <FormField
            label="Título de la incidencia"
            required
            hint={`Máximo ${MAX_TITLE} caracteres.`}
            error={errors.title}
          >
            {(field) => (
              <Input
                {...field}
                name="title"
                value={title}
                maxLength={MAX_TITLE}
                placeholder="Ej: Avería en puerta automática del garaje -1"
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
          </FormField>

          {/* Categoría: píldoras con radio nativo */}
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>
              Categoría
              <span className={styles.legendHint} aria-hidden="true">
                Opcional
              </span>
            </legend>
            <div className={styles.categoryGrid}>
              {CATEGORIES.map((item) => {
                const CategoryIcon = CATEGORY_ICONS[item.icon];
                const active = category === item.value;
                return (
                  <label
                    key={item.value}
                    htmlFor={`category-${item.value}`}
                    className={`${styles.pill} ${
                      active ? styles["pill--active"] : ""
                    }`}
                  >
                    <input
                      id={`category-${item.value}`}
                      className={styles.pillInput}
                      type="radio"
                      name="category"
                      value={item.value}
                      checked={active}
                      onChange={() => setCategory(item.value)}
                    />
                    <span className={styles.pillIcon} aria-hidden="true">
                      <CategoryIcon width={20} height={20} />
                    </span>
                    <span className={styles.pillText}>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Urgencia: píldoras con punto de color */}
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>
              Nivel de Urgencia
              <span className={styles.legendHint} aria-hidden="true">
                Por defecto: Media
              </span>
            </legend>
            <div className={styles.urgencyGrid}>
              {PRIORITIES.map((item) => {
                const active = priority === item.value;
                return (
                  <label
                    key={item.value}
                    htmlFor={`priority-${item.value}`}
                    className={`${styles.urgency} ${
                      active ? styles["urgency--active"] : ""
                    }`}
                  >
                    <input
                      id={`priority-${item.value}`}
                      className={styles.pillInput}
                      type="radio"
                      name="priority"
                      value={item.value}
                      checked={active}
                      onChange={() => setPriority(item.value)}
                    />
                    <span
                      className={`${styles.dot} ${styles[`dot--${item.tone}`]}`}
                      aria-hidden="true"
                    />
                    <span
                      className={`${styles.urgencyTitle} ${
                        active ? styles["urgencyTitle--active"] : ""
                      }`}
                    >
                      {item.label}
                    </span>
                    <span className={styles.urgencyHint}>{item.hint}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Ubicación exacta: dos campos que viajan juntos */}
          <div className={styles.locationRow}>
            <FormField
              label="Zona / Portal"
              hint={`Máximo ${MAX_LOCATION} caracteres.`}
              error={errors.location}
            >
              {(field) => (
                <Input
                  {...field}
                  name="zone"
                  value={zone}
                  maxLength={MAX_LOCATION}
                  placeholder="Ej: Portal 3 / Garaje -1"
                  onChange={(event) => setZone(event.target.value)}
                />
              )}
            </FormField>
            <FormField
              label="Detalle específico"
              hint={`Máximo ${MAX_LOCATION} caracteres.`}
              error={errors.location}
            >
              {(field) => (
                <Input
                  {...field}
                  name="detail"
                  value={detail}
                  maxLength={MAX_LOCATION}
                  placeholder="Ej: Rampa de acceso norte"
                  onChange={(event) => setDetail(event.target.value)}
                />
              )}
            </FormField>
          </div>

          <FormField
            label="Descripción detallada"
            required
            hint={`Máximo ${MAX_DESCRIPTION} caracteres · llevas ${description.length}.`}
            error={errors.description}
          >
            {(field) => (
              <Textarea
                {...field}
                name="description"
                rows={5}
                value={description}
                maxLength={MAX_DESCRIPTION}
                placeholder="Explica qué ocurre, desde cuándo se ha detectado la anomalía y si afecta a otros elementos comunes..."
                onChange={(event) => setDescription(event.target.value)}
              />
            )}
          </FormField>

          {/* Evidencias: sin endpoint todavía */}
          <div className={styles.block}>
            <span className={styles.blockLabel}>
              Evidencias fotográficas o vídeo
            </span>
            <div className={styles.dropzone} role="note">
              <span className={styles.dropIcon} aria-hidden="true">
                <CameraIcon width={22} height={22} />
              </span>
              <p className={styles.dropTitle}>
                Adjuntos no disponibles todavía
              </p>
              <p className={styles.dropHint}>
                La API aún no admite evidencias: anota la referencia del
                equipo o del espacio en la descripción.
              </p>
            </div>
          </div>

          {/* Opciones adicionales: pendientes de la API */}
          <div className={styles.options}>
            <label className={styles.option} htmlFor="contact-direct">
              <input id="contact-direct" type="checkbox" disabled />
              <span>Autorizar contacto directo del técnico por teléfono</span>
            </label>
            <label className={styles.option} htmlFor="notify-president">
              <input id="notify-president" type="checkbox" disabled />
              <span>Notificar también al presidente de la comunidad</span>
            </label>
            <p className={styles.optionsNote}>
              Opciones pendientes de la API de incidencias.
            </p>
          </div>

          <div className={styles.actions}>
            <Button
              variant="secondary"
              type="button"
              disabled={submitting}
              onClick={() => navigate("/issues")}
            >
              Cancelar
            </Button>
            <Button variant="primary" type="submit" disabled={submitting}>
              {submitting ? "Creando…" : "Crear incidencia"}
              {submitting ? null : <ArrowRightIcon width={16} height={16} />}
            </Button>
          </div>
        </form>

        {/* Columna derecha: guía y emergencia (~35 %) */}
        <aside className={styles.side}>
          <section className={styles.sideCard}>
            <div className={styles.sideHead}>
              <span className={styles.sideIcon} aria-hidden="true">
                <ShieldCheckIcon width={20} height={20} />
              </span>
              <h2 className={styles.sideTitle}>
                Trazabilidad y SLA Estimado
              </h2>
            </div>
            <ol className={styles.steps}>
              {TRACE_STEPS.map((step, index) => (
                <li key={step.title} className={styles.step}>
                  <span
                    className={`${styles.stepNum} ${
                      step.tone === "emerald"
                        ? styles["stepNum--emerald"]
                        : styles["stepNum--blue"]
                    }`}
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <span className={styles.stepBody}>
                    <span className={styles.stepTitle}>{step.title}</span>
                    <span className={styles.stepText}>{step.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className={`${styles.sideCard} ${styles["sideCard--danger"]}`}>
            <div className={styles.sideHead}>
              <span className={styles.sideIcon} aria-hidden="true">
                <WarningIcon width={22} height={22} />
              </span>
              <h2 className={styles.sideTitle}>
                ¿Es una emergencia crítica?
              </h2>
            </div>
            <p className={styles.dangerText}>
              Si se trata de una fuga de agua grave, atrapamiento en ascensor
              o fallo eléctrico total, no esperes a la tramitación estándar.
            </p>
            <a className={styles.callBtn} href={`tel:${EMERGENCY_PHONE}`}>
              <PhoneIcon width={18} height={18} />
              Llamar a Urgencias 24h
            </a>
          </section>
        </aside>
      </div>
    </section>
  );
}
