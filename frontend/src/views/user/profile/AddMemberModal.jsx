import { useState } from "react";
import { addMember } from "../../../api/communitiesApi.js";
import { isApiError } from "../../../api/client.js";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Modal from "../../../components/ui/Modal.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import { validateMemberLink } from "../../../utils/validators.js";
import styles from "./AddMemberModal.module.css";

/**
 * Diálogo «Vincular miembro» (`POST /communities/:id/members`,
 * solo `PRESIDENT`).
 *
 * El contrato admite `id_user` + `housing` opcional; la búsqueda de
 * usuarios no es posible porque `GET /users` se acota a la propia
 * comunidad, así que se pide el identificador manualmente (el backend
 * responde `404` si no existe y `409` si ya está vinculado/a otra
 * comunidad o si la comunidad está aforada).
 *
 * Errores: los `400` con `details.errors` y los `404`/`409` se
 * muestran en el `Alert role="alert"` del diálogo; el alta exitosa
 * avisa con toast, limpia el formulario y notifica a la vista madre
 * (`onAdded`) para que cierre y recargue la lista.
 *
 * @param {Object} props
 * @param {boolean} props.open - ¿Diálogo visible?
 * @param {number|string} props.communityId - Comunidad activa.
 * @param {() => void} props.onClose - Cierra el diálogo.
 * @param {() => void} props.onAdded - Alta completada (cerrar + recargar).
 * @returns {JSX.Element|null} Diálogo o `null` cerrado.
 */
export default function AddMemberModal({ open, communityId, onClose, onAdded }) {
  const showToast = useUiStore((state) => state.showToast);
  const [idUser, setIdUser] = useState("");
  const [housing, setHousing] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  /** Limpia el formulario (todos los caminos de cierre lo usan). */
  function resetForm() {
    setIdUser("");
    setHousing("");
    setErrors({});
    setFormError(null);
  }

  /** Cierra solo si no hay una petición en vuelo. */
  function handleClose() {
    if (submitting) return;
    resetForm();
    onClose();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const clientErrors = validateMemberLink({ id_user: idUser, housing });
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      await addMember(communityId, {
        id_user: Number(idUser),
        housing: housing.trim() || null,
      });
      showToast({ message: "Miembro vinculado a la comunidad", type: "success" });
      // La vista madre cierra el diálogo (`onAdded`); el formulario
      // se limpia aquí porque ese cierre no pasa por `handleClose`.
      resetForm();
      onAdded();
    } catch (error) {
      if (isApiError(error)) {
        const details = error.details;
        const serverErrors = Array.isArray(details?.errors)
          ? details.errors.join(" ")
          : null;
        setFormError(serverErrors ?? error.message);
      } else {
        setFormError("No se pudo vincular al miembro.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Vincular miembro"
      closeLabel="Cerrar diálogo"
    >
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

        <FormField
          label="Identificador de usuario"
          required
          hint="Número de cuenta del usuario a vincular."
          error={errors.id_user}
        >
          {(field) => (
            <Input
              {...field}
              name="id_user"
              inputMode="numeric"
              autoComplete="off"
              value={idUser}
              onChange={(event) => setIdUser(event.target.value)}
            />
          )}
        </FormField>

        <FormField
          label="Vivienda"
          hint="Opcional. Si se omite, se conserva la vivienda actual del usuario."
          error={errors.housing}
        >
          {(field) => (
            <Input
              {...field}
              name="housing"
              autoComplete="off"
              value={housing}
              onChange={(event) => setHousing(event.target.value)}
            />
          )}
        </FormField>

        <div className={styles.actions}>
          <Button variant="ghost" onClick={handleClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? "Vinculando…" : "Vincular"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
