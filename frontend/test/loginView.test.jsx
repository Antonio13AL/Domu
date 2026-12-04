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
  it('renderiza el formulario con los campos etiquetados y el botón de envío', async () => {
    renderLogin();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toHaveAttribute(
      'type',
      'submit'
    );
  });

  it('alterna la visibilidad de la contraseña sin enviar el formulario', async () => {
    renderLogin();

    const password = await screen.findByLabelText('Contraseña');
    expect(password).toHaveAttribute('type', 'password');

    const toggle = screen.getByRole('button', { name: 'Mostrar contraseña' });
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAttribute('aria-controls', 'login-password');

    await userEvent.click(toggle);

    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
  });
});
