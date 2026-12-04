import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../src/App.jsx';

/**
 * Vista de acceso (`LoginView`): campos etiquetados y alternancia
 * de visibilidad de la contraseña.
 */

/** Monta la aplicación en `/login`. */
function renderLogin() {
  window.history.pushState({}, '', '/login');
  return render(<App />);
}

describe('LoginView', () => {
  // Etiquetas visibles asociadas a cada campo (requisito WCAG 2.2 AA).
  it('renderiza el formulario con los campos etiquetados y el botón de envío', async () => {
    renderLogin();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })
    ).toBeInTheDocument();
    // getByLabelText valida la asociación label↔campo, no solo la presencia del texto.
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password');
    // type=submit explícito para que Intro envíe el formulario.
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toHaveAttribute(
      'type',
      'submit'
    );
  });

  // Mostrar u ocultar la contraseña no debe disparar el envío del formulario.
  it('alterna la visibilidad de la contraseña sin enviar el formulario', async () => {
    renderLogin();

    // Estado inicial: el campo de contraseña empieza oculto.
    const password = await screen.findByLabelText('Contraseña');
    expect(password).toHaveAttribute('type', 'password');

    const toggle = screen.getByRole('button', { name: 'Mostrar contraseña' });
    // type=button evita que el alternador dispare el envío del formulario.
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAttribute('aria-controls', 'login-password');

    await userEvent.click(toggle);

    // Tras el clic cambia el tipo conservando el valor escrito.
    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
  });
});
