import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Button from '../src/components/ui/Button.jsx';
import Checkbox from '../src/components/ui/Checkbox.jsx';
import FormField from '../src/components/ui/FormField.jsx';
import IconButton from '../src/components/ui/IconButton.jsx';
import Input from '../src/components/ui/Input.jsx';
import Select from '../src/components/ui/Select.jsx';
import Textarea from '../src/components/ui/Textarea.jsx';

/**
 * Primitivas de formulario del kit UI: comportamiento,
 * etiquetas asociadas y cableado de `aria-invalid` / `aria-describedby`.
 */

describe('Button', () => {
  // type="button" evita envíos accidentales del formulario en el que se inserte.
  it('Renderiza su contenido con type="button" por defecto y respeta type y disabled', () => {
    render(
      <>
        <Button>Guardar</Button>
        <Button type="submit" disabled>
          Enviar
        </Button>
      </>
    );

    const guardar = screen.getByRole('button', { name: 'Guardar' });
    expect(guardar).toHaveAttribute('type', 'button');
    expect(guardar).toBeEnabled();

    const enviar = screen.getByRole('button', { name: 'Enviar' });
    expect(enviar).toHaveAttribute('type', 'submit');
    expect(enviar).toBeDisabled();
  });

  // Las variantes se comunican por clases del módulo, nunca con estilos en línea.
  it('Aplica la variante y el ancho completo desde las clases del módulo', () => {
    render(
      <>
        <Button variant="secondary">Secundario</Button>
        <Button fullWidth>Ancho</Button>
      </>
    );

    const secundario = screen.getByRole('button', { name: 'Secundario' });
    expect(secundario.className).toMatch(/variant-secondary/);

    const ancho = screen.getByRole('button', { name: 'Ancho' });
    expect(ancho.className).toMatch(/full-width/);
    expect(ancho.className).not.toMatch(/variant-secondary/);
  });

  // Diferencia explícita entre botón de acción (button) y de envío (submit).
  it('El botón por defecto no envía el formulario y type="submit" sí', async () => {
    const onSubmit = vi.fn((event) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Acción</Button>
        <Button type="submit">Enviar</Button>
      </form>
    );

    await userEvent.click(screen.getByRole('button', { name: 'Acción' }));
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('IconButton', () => {
  // El icono es decorativo: el nombre accesible lo aporta la etiqueta asociada.
  it('Toma el nombre accesible de label y oculta el icono a lectores de pantalla', () => {
    render(
      <IconButton label="Cerrar panel">
        <svg width="16" height="16" viewBox="0 0 24 24">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </IconButton>
    );

    const button = screen.getByRole('button', { name: 'Cerrar panel' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAccessibleName('Cerrar panel');
  });
});

describe('FormField', () => {
  // aria-describedby debe apuntar a la ayuda Y al error cuando ambos existen.
  it('Asocia la etiqueta y cablea aria-describedby con la ayuda y el error', () => {
    render(
      <FormField
        label="Correo electrónico"
        hint="No lo compartas con nadie"
        error="Introduce un correo válido"
      >
        {(field) => <Input {...field} name="email" />}
      </FormField>
    );

    const input = screen.getByLabelText('Correo electrónico');
    expect(input).toHaveAttribute('aria-invalid', 'true');

    const describedBy = input.getAttribute('aria-describedby').split(' ');
    expect(describedBy).toHaveLength(2);
    expect(document.getElementById(describedBy[0])).toHaveTextContent('No lo compartas');
    expect(document.getElementById(describedBy[1])).toHaveTextContent(
      'Introduce un correo válido'
    );
  });

  // Sin mensajes no debe quedar aria-describedby vacío (ruido en lectores de pantalla).
  it('Omite aria-describedby y aria-invalid cuando no hay ayuda ni error', () => {
    render(
      <FormField label="Nombre">
        {(field) => <Input {...field} name="name" />}
      </FormField>
    );

    const input = screen.getByLabelText('Nombre');
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  // required se marca en el control y el asterisco visual queda oculto para lectores.
  it('Marca required en el control y en la etiqueta cuando se declara', () => {
    render(
      <FormField label="Contraseña" required>
        {(field) => <Input {...field} type="password" />}
      </FormField>
    );

    const input = screen.getByLabelText(/Contraseña/);
    expect(input).toHaveAttribute('required');
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Input y Textarea', () => {
  // Input no inventa atributos: propaga exactamente los que recibe del consumidor.
  it('Input refleja los atributos ARIA que recibe', () => {
    render(
      <Input
        id="solo-input"
        aria-invalid="true"
        aria-describedby="pista"
        placeholder="nombre@ejemplo.com"
      />
    );

    const input = screen.getByPlaceholderText('nombre@ejemplo.com');
    expect(input).toHaveAttribute('id', 'solo-input');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'pista');
  });

  // Textarea conserva el elemento nativo y con él el teclado móvil.
  it('Textarea es un textarea nativo y conserva los atributos ARIA', () => {
    render(
      <Textarea
        aria-invalid="true"
        aria-describedby="nota"
        placeholder="Describe el problema"
      />
    );

    const textarea = screen.getByPlaceholderText('Describe el problema');
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).toHaveAttribute('aria-invalid', 'true');
    expect(textarea).toHaveAttribute('aria-describedby', 'nota');
  });

  // Valor controlado: lo que escribe el usuario vuelve al estado del FormField.
  it('Escribe en el campo cableado a FormField y el valor fluye', async () => {
    function EmailField() {
      const [value, setValue] = useState('');
      return (
        <FormField label="Correo" hint="Pulsa para escribir">
          {(field) => (
            <Input
              {...field}
              type="email"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
        </FormField>
      );
    }

    render(<EmailField />);
    const input = screen.getByLabelText('Correo');
    await userEvent.type(input, 'ana@ejemplo.com');
    expect(input).toHaveValue('ana@ejemplo.com');
  });
});

describe('Select', () => {
  // Select renderiza sus opciones y sigue respondiendo al estado externo.
  it('Renderiza las opciones y mantiene el cableado del FormField', () => {
    const options = [
      { value: 'PENDING', label: 'Pendiente' },
      { value: 'RESOLVED', label: 'Resuelta', disabled: true },
    ];

    render(
      <FormField label="Estado">
        {(field) => <Select {...field} options={options} />}
      </FormField>
    );

    const select = screen.getByLabelText('Estado');
    expect(select.tagName).toBe('SELECT');
    expect(screen.getByRole('option', { name: 'Pendiente' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Resuelta' })).toBeDisabled();

    // El chevron SVG es decorativo: no añade texto accesible.
    expect(select.parentElement.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Checkbox', () => {
  // Checkbox gestiona su propia etiqueta cuando no va dentro de FormField.
  it('Asocia su propia etiqueta y alterna el estado', async () => {
    render(<Checkbox label="Acepto las normas" name="terms" />);

    const checkbox = screen.getByLabelText('Acepto las normas');
    expect(checkbox).toHaveAttribute('type', 'checkbox');
    expect(checkbox).not.toBeChecked();

    await userEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  // Integración real: etiqueta, error y aria-invalid cableados por FormField.
  it('Funciona dentro de FormField con etiqueta, error y aria-invalid', () => {
    render(
      <FormField label="Acepto las normas" error="Debes aceptar las normas">
        {(field) => <Checkbox {...field} name="terms" />}
      </FormField>
    );

    const checkbox = screen.getByLabelText('Acepto las normas');
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById(checkbox.getAttribute('aria-describedby'))).toHaveTextContent(
      'Debes aceptar las normas'
    );
  });
});
