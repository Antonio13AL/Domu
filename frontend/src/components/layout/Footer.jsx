import { Link } from "react-router-dom";
import styles from "./Footer.module.css";

/**
 * Pie de página compartido por los dos armazones.
 *
 * @param {Object} [props]
 * @param {{to: string, label: string}} [props.backLink] - Enlace de
 *   vuelta opcional (armazón público: p. ej. «Regístrate»).
 * @param {boolean} [props.wide=false] - Variante ancha para el área
 *   autenticada: se desplaza con la sidebar fija y adopta el ancho
 *   máximo del contenido (`app-main__container`) para que el texto
 *   quede alineado con las vistas.
 * @returns {JSX.Element} Elemento `footer` con copyright y enlace opcional.
 */
export default function Footer({ backLink, wide = false }) {
  const classes = wide
    ? `${styles["auth-footer"]} ${styles["auth-footer--wide"]}`
    : styles["auth-footer"];

  return (
    <footer className={classes}>
      <div className={styles["auth-footer__inner"]}>
        <p className={styles["auth-footer__text"]}>
          © {new Date().getFullYear()} Domu. Todos los derechos reservados.
        </p>
        {backLink ? (
          <Link className={styles["auth-footer__link"]} to={backLink.to}>
            {backLink.label}
          </Link>
        ) : null}
      </div>
    </footer>
  );
}
