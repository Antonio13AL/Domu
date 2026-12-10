import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { isApiError } from "../../../api/client.js";
import { createIssue } from "../../../api/issuesApi.js";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import Card from "../../../components/ui/Card.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Select from "../../../components/ui/Select.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  getIssueCategoryLabel,
  getPriorityLabel,
} from "../../../utils/formatters.js";
import {
  ISSUE_MAX_DESCRIPTION as MAX_DESCRIPTION,
  ISSUE_MAX_TITLE as MAX_TITLE,
  validateIssueForm,
} from "../../../utils/validators.js";
import styles from "./IssueCreateView.module.css";

const CATEGORY_VALUES = [
  "PLUMBING",
  "ELECTRICAL",
  "ELEVATOR",
  "CLEANING",
  "SECURITY",
  "OTHER",
];
const PRIORITY_VALUES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

const CATEGORY_OPTIONS = [
  { value: "", label: "Sin categoría" },
  ...CATEGORY_VALUES.map((value) => ({
    value,
    label: getIssueCategoryLabel(value),
  })),
];
const PRIORITY_OPTIONS = PRIORITY_VALUES.map((value) => ({
  value,
  label: getPriorityLabel(value),
}));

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

    setSubmitting(true);
    try {
      const { issue } = await createIssue(communityId, {
        title: title.trim(),
        description: description.trim(),
        category: category || null,
        priority,
      });
      showToast({
        message: `Incidencia #${issue.id_issue} creada`,
        type: "success",
      });
      navigate("/issues");
    } catch (error) {
      // El mensaje ya viene en español desde el contrato de la API;
      // si nombra un campo conocido, también se marca inline.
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
        <h1 className={styles.title}>Reportar incidencia</h1>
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
        <p className={styles.eyebrow}>Nueva incidencia</p>
        <h1 id="issue-create-title" className={styles.title}>
          Reportar incidencia
        </h1>
        <p className={styles.lead}>
          Describe el problema con el mayor detalle posible: dónde ocurre,
          desde cuándo y cualquier referencia que ayude a localizarlo.
        </p>
      </header>

      <form
        className={styles.form}
        noValidate
        aria-busy={submitting}
        onSubmit={handleSubmit}
      >
        {formError ? (
          <Alert variant="danger" role="alert">
            {formError}
          </Alert>
        ) : null}

        <Card title="Detalles de la incidencia" titleAs="h2">
          <div className={styles.fields}>
            <FormField
              label="Título"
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
                  placeholder="Ej.: Avería motor puerta de garaje -5"
                  onChange={(event) => setTitle(event.target.value)}
                />
              )}
            </FormField>

            <FormField
              label="Descripción"
              required
              hint={`Máximo ${MAX_DESCRIPTION} caracteres · llevas ${description.length}.`}
              error={errors.description}
            >
              {(field) => (
                <Textarea
                  {...field}
                  name="description"
                  rows={6}
                  value={description}
                  maxLength={MAX_DESCRIPTION}
                  placeholder="Qué ocurre, dónde y desde cuándo. Añade referencias (portal, planta, equipo)."
                  onChange={(event) => setDescription(event.target.value)}
                />
              )}
            </FormField>

            <div className={styles.row}>
              <FormField label="Categoría" error={errors.category}>
                {(field) => (
                  <Select
                    {...field}
                    name="category"
                    options={CATEGORY_OPTIONS}
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  />
                )}
              </FormField>

              <FormField label="Prioridad" error={errors.priority}>
                {(field) => (
                  <Select
                    {...field}
                    name="priority"
                    options={PRIORITY_OPTIONS}
                    value={priority}
                    onChange={(event) => setPriority(event.target.value)}
                  />
                )}
              </FormField>
            </div>
          </div>
        </Card>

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
          </Button>
        </div>
      </form>
    </section>
  );
}
