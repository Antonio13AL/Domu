import { useState } from "react";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import StepHead from "./StepHead.jsx";
import styles from "./SpaceSwapSection.module.css";

/**
 * Bloque 1 del editable: espacio actual de la reserva y selector de una
 * instalación alternativa.
 *
 * Réplica del bloque «Espacio Común de la Reserva» de
 * `examples/reservaeditar.html` sobre datos reales: la tarjeta actual
 * muestra el `space_name` de la reserva y los datos del catálogo
 * (`GET /spaces/:id`), y el botón «Cambiar espacio» despliega las
 * opciones en modo `radio` accesible. El backend solo admite cambiar el
 * espacio mientras la reserva sigue `PENDING`, así que el botón se omite
 * cuando la vista está bloqueada.
 *
 * @param {Object} props
 * @param {object[]|null} props.spaces - Catálogo de espacios (`null` mientras carga).
 * @param {string} props.value - Nombre del espacio seleccionado.
 * @param {(name: string) => void} props.onChange - Cambio de espacio.
 * @param {boolean} [props.disabled=false] - Bloquea el selector (reserva no editable).
 * @returns {JSX.Element} Sección «Espacio Común de la Reserva».
 */
export default function SpaceSwapSection({
  spaces,
  value,
  onChange,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const active = spaces?.find((item) => item.name === value) ?? null;

  return (
    <section className={styles.block} aria-labelledby="edit-facility">
      <StepHead
        step={1}
        id="edit-facility"
        title="Espacio Común de la Reserva"
        subtitle="Instalación comunitaria asignada actualmente"
        action={
          disabled ? null : (
            <button
              type="button"
              className={styles.swap}
              aria-expanded={open}
              onClick={() => setOpen((prev) => !prev)}
            >
              <span className={styles.swapIcon} aria-hidden="true">
                ⇄
              </span>
              {open ? "Ocultar selector" : "Cambiar espacio"}
            </button>
          )
        }
      />
      {/* Tarjeta con los datos actuales de la reserva. */}
      <div className={styles.current}>
        <div className={styles.cell}>
          <p className={styles.cellLabel}>Instalación</p>
          <p className={styles.cellValue}>{value || "—"}</p>
        </div>
        <div className={styles.cell}>
          <p className={styles.cellLabel}>Características</p>
          <p className={styles.cellDetail}>
            {active?.equipment || "Sin equipamiento anotado"}
          </p>
        </div>
        <div className={styles.cell}>
          <p className={styles.cellLabel}>Aforo</p>
          <p className={styles.cellDetail}>
            {active?.capacity ? `${active.capacity} plazas` : "—"}
          </p>
        </div>
      </div>
      {/* Selector desplegable de una instalación alternativa. */}
      {open && !disabled ? (
        <div className={styles.panel}>
          <p className={styles.panelTitle}>
            Selecciona una instalación alternativa:
          </p>
          {spaces === null ? (
            <div className={styles.options}>
              {[0, 1, 2].map((n) => (
                <Skeleton key={n} variant="rect" height="4.5rem" />
              ))}
            </div>
          ) : spaces.length === 0 ? (
            <p className={styles.panelEmpty}>
              Sin espacios disponibles en el catálogo.
            </p>
          ) : (
            <div
              className={styles.options}
              role="radiogroup"
              aria-label="Instalaciones alternativas"
            >
              {spaces.map((item) => {
                const isActive = item.name === value;
                return (
                  <button
                    key={item.name}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={[
                      styles.option,
                      isActive ? styles["option--active"] : null,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => onChange(item.name)}
                  >
                    <span className={styles.optionName}>{item.name}</span>
                    <span className={styles.optionDetail}>
                      {item.equipment || "Espacio común"}
                      {item.capacity ? ` · ${item.capacity} plazas` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
