import { cloneElement, isValidElement, useId, useState } from 'react';
import styles from './Tooltip.module.css';

/**
 * Tooltip del kit de UI.
 *
 * @param {Object} props
 * @param {import('react').ReactNode} props.content - Texto del tooltip.
 * @param {'top'|'bottom'} [props.placement='top'] - Ubicación respecto al desencadenante.
 * @param {import('react').ReactElement} props.children - Desencadenante enfocable.
 * @returns {JSX.Element} Desencadenante con tooltip asociado.
 */
export default function Tooltip({ content, placement = 'top', children }) {
  const id = useId();
  const [open, setOpen] = useState(false);

  // Sin elemento válido no hay forma de asociar la descripción.
  if (!isValidElement(children)) {
    return children;
  }

  const childProps = children.props;
  const trigger = cloneElement(children, {
    'aria-describedby': open ? id : undefined,
    onMouseEnter: (event) => {
      childProps.onMouseEnter?.(event);
      setOpen(true);
    },
    onMouseLeave: (event) => {
      childProps.onMouseLeave?.(event);
      setOpen(false);
    },
    onFocus: (event) => {
      childProps.onFocus?.(event);
      setOpen(true);
    },
    onBlur: (event) => {
      childProps.onBlur?.(event);
      setOpen(false);
    },
    onKeyDown: (event) => {
      childProps.onKeyDown?.(event);
      if (event.key === 'Escape') setOpen(false);
    },
  });

  const tooltipClasses = [
    styles.tooltip,
    styles[`placement-${placement}`] || styles['placement-top'],
  ].join(' ');

  return (
    <span className={styles.wrapper}>
      {trigger}

      {open ? (
        <span role="tooltip" id={id} className={tooltipClasses}>
          {content}
        </span>
      ) : null}
    </span>
  );
}
