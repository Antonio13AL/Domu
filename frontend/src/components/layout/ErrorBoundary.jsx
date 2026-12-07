import { Component } from 'react';
import ErrorState from '../ui/ErrorState.jsx';
import styles from './ErrorBoundary.module.css';

/**
 * Límite de errores de render de la aplicación.
 *
 * Excepción deliberada a la regla «solo componentes funcionales con
 * hooks»: React no expone ningún hook para capturar errores de render
 * (`getDerivedStateFromError` y `componentDidCatch` existen únicamente en
 * componentes de clase) y este es su uso canónico. Es la única clase del
 * proyecto.
 *
 * - Fallback accesible: reutiliza `ErrorState` con `role="alert"`
 *   (anuncio inmediato), el título como `h1` —sustituye a toda la
 *   página— y acción de reintento. No muestra el mensaje crudo del
 *   error (podría filtrar internals): el detalle solo va a consola.
 * - Registro: `componentDidCatch` escribe el error y su
 *   `componentStack` con `console.error` y un prefijo filtrable.
 * - Reintento: limpia el estado y vuelve a montar los hijos; si
 *   fallan de nuevo, el límite vuelve a capturar —nunca queda una
 *   pantalla en blanco—.
 *
 * Se monta en la raíz (`main.jsx`), fuera del router: el fallback no
 * necesita enlaces ni navegación, solo reintentar.
 *
 * @param {Object} props
 * @param {import('react').ReactNode} props.children - Subárbol protegido.
 * @returns {JSX.Element} Los hijos o el fallback de error.
 */
export default class ErrorBoundary extends Component {
  /** Estado del límite: `error` activa el fallback. */
  state = { error: null };

  /**
   * Fase de render: captura el error antes de pintar el árbol roto.
   *
   * @param {Error} error - Error lanzado por algún hijo.
   * @returns {{error: Error}} Nuevo estado con el error.
   */
  static getDerivedStateFromError(error) {
    return { error };
  }

  /**
   * Fase de compromiso: registra el error para diagnóstico.
   *
   * @param {Error} error - Error capturado.
   * @param {{componentStack?: string}} info - Pila de componentes de React.
   */
  componentDidCatch(error, info) {
    console.error(
      '[ErrorBoundary] Error de render capturado:',
      error,
      info?.componentStack ?? '',
    );
  }

  /** Restablece el límite (acción de reintento del fallback). */
  handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;

    if (error) {
      return (
        <div className={styles.boundary}>
          <ErrorState
            title="Algo salió mal"
            titleAs="h1"
            message="Se produjo un error inesperado al mostrar la página. Inténtalo de nuevo; si el problema continúa, recarga el navegador."
            onRetry={this.handleRetry}
          />
        </div>
      );
    }

    return this.props.children;
  }
}
