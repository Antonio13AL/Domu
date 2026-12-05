import { useId } from 'react';
import styles from './Tabs.module.css';

/**
 * Pestañas del kit de UI (patrón APG con activación manual).
 *
 * `role="tablist"` con nombre accesible, `role="tab"` con
 * `aria-selected` y `aria-controls`, y `role="tabpanel"` etiquetado
 * por la pestaña activa. Solo la pestaña seleccionada tiene
 * `tabindex="0"` (navegación móvil de foco); las flechas mueven el
 * foco sin seleccionar —la selección ocurre con clic, `Enter` o
 * `Espacio` (activación manual, segura cuando el panel tarda en
 * cargar)— y `Home`/`End` van a los extremos.
 *
 * El componente es controlado: `value` debe ser uno de los `id` de
 * `tabs` (si no coincide, se toma el primero) y `onChange` recibe el
 * `id` elegido. Cada pestaña aporta su `content` para el panel.
 *
 * @param {Object} props
 * @param {{id: string, label: import('react').ReactNode, content?: import('react').ReactNode}[]} props.tabs
 *   Definición de las pestañas.
 * @param {string} props.value - `id` de la pestaña activa.
 * @param {(id: string) => void} [props.onChange] - Notifica la selección.
 * @param {string} props.label - Nombre accesible del `tablist`.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element} Pestañas con su panel asociado.
 */
export default function Tabs({ tabs = [], value, onChange, label, className }) {
  const uid = useId();
  const activeTab = tabs.find((tab) => tab.id === value) ?? tabs[0];

  /**
   * Mueve el foco entre pestañas sin seleccionar (activación manual).
   * Se suscribe en cada botón: los botones son elementos interactivos
   * y evitan las restricciones de manejadores sobre elementos estáticos.
   *
   * @param {KeyboardEvent} event - Tecla pulsada con foco en la pestaña.
   */
  const handleTabKeyDown = (event) => {
    const tablist = event.currentTarget.parentElement;
    const buttons = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const currentIndex = buttons.indexOf(event.currentTarget);

    let nextIndex;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % buttons.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = buttons.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    buttons[nextIndex]?.focus();
  };

  const wrapperClasses = [styles.tabs, className].filter(Boolean).join(' ');

  return (
    <div className={wrapperClasses}>
      <div role="tablist" aria-label={label} className={styles.tablist}>
        {tabs.map((tab) => {
          const selected = tab.id === activeTab?.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${uid}${tab.id}`}
              aria-selected={selected}
              aria-controls={`${uid}${tab.id}-panel`}
              tabIndex={selected ? 0 : -1}
              className={
                selected ? `${styles.tab} ${styles['tab--selected']}` : styles.tab
              }
              onKeyDown={handleTabKeyDown}
              onClick={() => onChange?.(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab ? (
        <div
          key={activeTab.id}
          role="tabpanel"
          id={`${uid}${activeTab.id}-panel`}
          aria-labelledby={`${uid}${activeTab.id}`}
          tabIndex={0}
          className={styles.panel}
        >
          {activeTab.content ?? null}
        </div>
      ) : null}
    </div>
  );
}
