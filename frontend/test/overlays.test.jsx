import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ConfirmDialog from '../src/components/ui/ConfirmDialog.jsx';
import Drawer from '../src/components/ui/Drawer.jsx';
import Modal from '../src/components/ui/Modal.jsx';

/**
 * Superposiciones del kit UI: `Modal`, `Drawer` y `ConfirmDialog`
 * (focus trap, `Escape`, scrim y restauración de foco).
 */

/** Modal controlado con disparador propio, para probar apertura y cierre. */
function ModalHarness({ onClose }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          onClose?.();
        }}
        title="Editar perfil"
      >
        <button type="button">Primero</button>
        <button type="button">Último</button>
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('expone el diálogo, bloquea el scroll y cierra con Escape y con el botón', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ModalHarness onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar perfil' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');

    // Reabre y cierra con el botón de la cabecera.
    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('cicla el foco con Tab y Shift+Tab dentro del diálogo', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole('button', { name: 'Abrir' }));

    const dialog = screen.getByRole('dialog');
    const closeBtn = within(dialog).getByRole('button', { name: 'Cerrar' });
    const primero = within(dialog).getByRole('button', { name: 'Primero' });
    const ultimo = within(dialog).getByRole('button', { name: 'Último' });

    expect(closeBtn).toHaveFocus();
    await user.tab();
    expect(primero).toHaveFocus();
    await user.tab();
    expect(ultimo).toHaveFocus();
    // Envuelve al inicio y, con Shift, hacia atrás.
    await user.tab();
    expect(closeBtn).toHaveFocus();
    await user.tab({ shift: true });
    expect(ultimo).toHaveFocus();
  });

  it('restaura el foco al disparador tras cerrar', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: 'Abrir' });

    await user.click(trigger);
    expect(trigger).not.toHaveFocus();

    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  });

  it('cierra al pulsar el scrim', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole('button', { name: 'Abrir' }));

    // El listener de cierre es nativo (sin handlers JSX en el overlay).
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Drawer', () => {
  it('ancla el panel al lateral, gestiona el foco y cierra con Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(
      <Drawer open side="left" onClose={onClose} title="Filtros">
        <button type="button">Aplicar</button>
      </Drawer>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Filtros' });
    expect(dialog.className).toMatch(/side-left/);
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    // Lateral por defecto a la derecha.
    rerender(
      <Drawer open onClose={onClose} title="Filtros">
        <button type="button">Aplicar</button>
      </Drawer>,
    );
    expect(screen.getByRole('dialog').className).toMatch(/side-right/);

    rerender(
      <Drawer open={false} onClose={onClose} title="Filtros">
        <button type="button">Aplicar</button>
      </Drawer>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ConfirmDialog', () => {
  it('usa alertdialog, muestra el mensaje y enfoca Cancelar', () => {
    render(
      <ConfirmDialog
        open
        onClose={() => {}}
        onConfirm={() => {}}
        title="Eliminar incidencia"
        message="¿Seguro que quieres eliminarla? No se puede deshacer."
      />,
    );

    const dialog = screen.getByRole('alertdialog', {
      name: 'Eliminar incidencia',
    });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(/No se puede deshacer\./)).toBeInTheDocument();
    // Foco inicial en la opción segura (acciones destructivas).
    expect(
      within(dialog).getByRole('button', { name: 'Cancelar' }),
    ).toHaveFocus();
  });

  it('confirma, cancela y deshabilita ambos botones con loading', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const props = {
      open: true,
      onClose: onCancel,
      onConfirm,
      title: "Cerrar sesión",
      message: "¿Continuar?",
    };
    const { rerender } = render(<ConfirmDialog {...props} />);

    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(<ConfirmDialog {...props} loading />);
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });
});
