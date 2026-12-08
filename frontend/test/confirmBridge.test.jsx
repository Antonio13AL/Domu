import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ConfirmDialog from '../src/components/ui/ConfirmDialog.jsx';
import { useConfirm } from '../src/hooks/useConfirm.jsx';

/**
 * Integración `useConfirm` → `ConfirmDialog`:
 *
 * Cubre el puente `dialogProps`: que la vista pueda esparcir el retorno
 * del hook sin cablear props a mano, sin dejar el `alertdialog` sin
 * nombre accesible y sin colgar la promesa al cerrar.
 */

/**
 * Vista de prueba mínimo que replica el uso previsto: hook +
 * `<ConfirmDialog {...dialogProps} />`.
 *
 * @param {Object} props
 * @param {(answer: boolean) => void} [props.onResolved] - Observa la promesa.
 * @returns {JSX.Element} Botón disparador + diálogo esparcido.
 */
function ConfirmHost({ onResolved }) {
  const { confirm, dialogProps } = useConfirm();

  return (
    <>
      <button
        type="button"
        onClick={() => {
          confirm('¿Eliminar la incidencia? No se puede deshacer.', {
            title: 'Eliminar incidencia',
            confirmLabel: 'Eliminar',
          }).then((answer) => onResolved?.(answer));
        }}
      >
        Eliminar
      </button>
      <ConfirmDialog {...dialogProps} />
    </>
  );
}

describe('Puente useConfirm → ConfirmDialog', () => {
  // Sin options.title el diálogo debe heredar un título por defecto:
  // un alertdialog sin nombre accesible incumple WCAG 4.1.2.
  it('abre el diálogo con el título por defecto cuando options no lo trae', async () => {
    const user = userEvent.setup();

    function BareHost() {
      const { confirm, dialogProps } = useConfirm();
      return (
        <>
          <button type="button" onClick={() => confirm('¿Seguro?')}>
            Aceptar
          </button>
          <ConfirmDialog {...dialogProps} />
        </>
      );
    }

    render(<BareHost />);
    await user.click(screen.getByRole('button', { name: 'Aceptar' }));

    // Nombre accesible no vacío (el default evita el <h2> huérfano).
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Confirmar',
    });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveTextContent('¿Seguro?');
  });

  // El flujo idiomático `if (await confirm())` debe completarse en éxito.
  it('acepta: cierra el diálogo y resuelve la promesa en true', async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();

    render(<ConfirmHost onResolved={onResolved} />);
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));

    const dialog = await screen.findByRole('alertdialog', {
      name: 'Eliminar incidencia',
    });
    expect(dialog).toHaveTextContent('No se puede deshacer.');
    // Las options del hook llegan al componente (botón «Eliminar»).
    // Acotado al diálogo: el disparador también se llama «Eliminar».
    const confirmButton = within(dialog).getByRole('button', {
      name: 'Eliminar',
    });
    expect(confirmButton).toBeInTheDocument();

    await user.click(confirmButton);

    await waitFor(() => expect(onResolved).toHaveBeenCalledWith(true));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  // Tanto el botón Cancelar como `Esc` deben resolver en false (no colgar).
  it('cancela con el botón y resuelve la promesa en false', async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();

    render(<ConfirmHost onResolved={onResolved} />);
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    await screen.findByRole('alertdialog');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(onResolved).toHaveBeenCalledWith(false));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  // `Esc` cierra vía useFocusTrap → onClose → dismiss (mismo camino).
  it('cierra con Escape y resuelve la promesa en false', async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();

    render(<ConfirmHost onResolved={onResolved} />);
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    await screen.findByRole('alertdialog');

    await user.keyboard('{Escape}');

    await waitFor(() => expect(onResolved).toHaveBeenCalledWith(false));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  // Cerrar y volver a abrir no arrastra la petición anterior.
  it('permite reabrir tras cerrar sin resolver promesas anteriores', async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();

    render(<ConfirmHost onResolved={onResolved} />);

    // Primera petición: se descarta con Cancelar.
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(onResolved).toHaveBeenLastCalledWith(false));

    // Segunda petición: se acepta y resuelve en true.
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(onResolved).toHaveBeenLastCalledWith(true));

    expect(onResolved).toHaveBeenCalledTimes(2);
  });

  // El mapeo viene fijado por el hook: la vista no puede colgar la promesa.
  it('dialogProps expone onClose/onConfirm resolviendo y title garantizado', () => {
    const { result } = renderHook(() => useConfirm());

    // Cerrado: open false y title con default (nunca undefined).
    expect(result.current.dialogProps.open).toBe(false);
    expect(result.current.dialogProps.title).toBe('Confirmar');
    expect(typeof result.current.dialogProps.onClose).toBe('function');
    expect(typeof result.current.dialogProps.onConfirm).toBe('function');

    // Abierto: title/message proceden del request.
    act(() => {
      result.current.confirm('¿Archivar?', { title: 'Archivar incidencia' });
    });
    expect(result.current.dialogProps.open).toBe(true);
    expect(result.current.dialogProps.title).toBe('Archivar incidencia');
    expect(result.current.dialogProps.message).toBe('¿Archivar?');

    // onConfirm resuelve en true y cierra.
    act(() => {
      result.current.dialogProps.onConfirm();
    });
    expect(result.current.dialogProps.open).toBe(false);
  });
});
