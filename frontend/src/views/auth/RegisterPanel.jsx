import ConciergeIcon from "../../assets/concierge.svg?react";
import styles from "./RegisterPanel.module.css";

/**
 * Panel lateral de la ruta de registro (`aside` de `AuthLayout`).
 *
 * Guía "Alta segura en 3 pasos" + tarjeta "¿No encuentras tu código?"" del
 * mockup `examples/registro.html`, con copy honesto: sin promesas de
 * verificación criptográfica, recibos personalizados ni atención 24/7 que
 * aún no existen en el producto. El titular (`h2` "Alta segura en 3
 * pasos") lo aporta `AuthLayout` vía `asideTitle`; aquí va el contenido
 * debajo.
 *
 * @returns {JSX.Element} Contenido del panel lateral de registro.
 */
export default function RegisterPanel() {
  return (
    <>
      <p className={styles.intro}>
        Tu administración revisa cada alta para que solo los residentes
        autorizados accedan a la información de la finca.
      </p>

      <ol className={styles.steps}>
        <li className={styles.step}>
          <h3 className={styles.step__title}>Valida tu código de finca</h3>
          <p className={styles.step__text}>
            Introduce la clave alfanumérica única emitida por tu administrador
            para identificar tu edificio.
          </p>
        </li>
        <li className={styles.step}>
          <h3 className={styles.step__title}>Vincula tu vivienda</h3>
          <p className={styles.step__text}>
            Asocia tu portal, planta y puerta para participar en las juntas y
            votaciones de tu comunidad.
          </p>
        </li>
        <li className={styles.step}>
          <h3 className={styles.step__title}>
            Accede a reservas, juntas e incidencias
          </h3>
          <p className={styles.step__text}>
            Gestiona zonas comunes, consulta las actas convocadas y reporta
            incidencias desde un solo panel.
          </p>
        </li>
      </ol>

      <div className={styles.card}>
        <span className={styles.card__icon} aria-hidden="true">
          <ConciergeIcon />
        </span>
        <div>
          <h3 className={styles.card__title}>¿No encuentras tu código?</h3>
          <p className={styles.card__text}>
            Si no dispones de tu invitación, solicítala a la administración de
            tu finca para verificar tu titularidad.
          </p>
        </div>
      </div>
    </>
  );
}
