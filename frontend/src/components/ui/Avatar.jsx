import styles from './Avatar.module.css';

/**
 * Iniciales de un nombre o correo (máx. dos palabras).
 *
 * @param {string} name - Nombre completo o correo.
 * @returns {string} Iniciales en mayúsculas; `?` si no hay datos.
 */
function getInitials(name) {
  const words = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();
}

/**
 * Avatar de iniciales del kit de UI.
 *
 * Sin imágenes remotas: dibuja las iniciales sobre un círculo con el color de
 * marca. Es decorativo por diseño (`aria-hidden`): el nombre de la persona
 * siempre debe acompañarlo como texto visible en la vista (así lo hace ya el
 * `Topbar`), evitando anuncios duplicados por lectores de pantalla.
 *
 * @param {Object} props
 * @param {string} [props.name=''] - Nombre del usuario (fuente de las iniciales).
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Tamaño: 32, 40 o 56 px.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element} Avatar circular con iniciales.
 */
export default function Avatar({ name = '', size = 'md', className }) {
  const classes = [styles.avatar, styles[`size-${size}`], className]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}
