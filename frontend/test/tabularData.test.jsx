import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DataTable from '../src/components/ui/DataTable.jsx';
import Pagination from '../src/components/ui/Pagination.jsx';
import Tabs from '../src/components/ui/Tabs.jsx';

/**
 * Datos tabulares del kit UI: `DataTable` (tabla + variante tarjetas),
 * `Pagination` y `Tabs` (activación manual).
 */

const columns = [
  { key: 'title', header: 'Título', width: '180px' },
  { key: 'status', header: 'Estado', render: (row) => row.statusLabel },
  { key: 'when', header: 'Fecha' },
  {
    key: 'actions',
    header: 'Acciones',
    actions: true,
    align: 'end',
    render: () => <button type="button">Ver</button>,
  },
];

const rows = [
  { id: 1, title: 'Fuga en el portal', statusLabel: 'Pendiente', when: '01/12/2026' },
  { id: 2, title: 'Ascensor averiado', statusLabel: 'Resuelta', when: '02/12/2026' },
];

describe('DataTable', () => {
  // La variante tabla es la de escritorio: cabeceras con scope, celdas
  // y `rowKey` aplicado en las dos variantes (tabla + tarjetas × 2 filas).
  it('renderiza la tabla con nombre accesible, cabeceras y celdas', () => {
    const rowKey = vi.fn((row) => row.id);
    render(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        caption="Incidencias de la comunidad"
      />,
    );

    const table = screen.getByRole('table', { name: 'Incidencias de la comunidad' });
    const headers = within(table).getAllByRole('columnheader');
    expect(headers).toHaveLength(4);
    expect(headers[0]).toHaveAttribute('scope', 'col');
    expect(headers[0]).toHaveTextContent('Título');
    // Ancho de columna declarado en la configuración.
    expect(headers[0]).toHaveStyle({ width: '180px' });
    // Columna con `render` y columna sin `render` (campo de la fila).
    expect(within(table).getByText('Pendiente')).toBeInTheDocument();
    expect(within(table).getByText('Fuga en el portal')).toBeInTheDocument();

    expect(rowKey).toHaveBeenCalledTimes(4);
    expect(rowKey.mock.calls[0][0]).toEqual(rows[0]);
  });

  // La variante tarjetas (< 768 px) usa la columna primaria como título
  // y vuelca el resto como pares etiqueta/valor con las acciones al pie.
  it('pinta la variante tarjetas con título, campos y acciones', () => {
    render(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey="id"
        caption="Incidencias de la comunidad"
      />,
    );

    const list = screen.getByRole('list', { name: 'Incidencias de la comunidad' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);

    expect(within(items[0]).getByText('Fuga en el portal')).toBeInTheDocument();
    expect(within(items[0]).getByText('Estado').tagName).toBe('DT');
    expect(within(items[0]).getByText('Pendiente')).toBeInTheDocument();
    expect(within(items[0]).getByRole('button', { name: 'Ver' })).toBeInTheDocument();
  });

  it('muestra el mensaje vacío en ambas variantes conservando cabeceras', () => {
    render(
      <DataTable
        columns={columns}
        rows={[]}
        caption="Incidencias"
        emptyMessage="Sin incidencias por ahora"
      />,
    );

    // Mensaje visible en la tabla y en la lista de tarjetas.
    expect(screen.getAllByText('Sin incidencias por ahora')).toHaveLength(2);
    expect(
      within(screen.getByRole('table')).getAllByRole('columnheader'),
    ).toHaveLength(4);
  });
});

describe('Pagination', () => {
  it('expone la navegación con nombre accesible y el resumen visible', () => {
    render(<Pagination page={3} totalPages={10} total={120} onPageChange={vi.fn()} />);

    const nav = screen.getByRole('navigation', { name: 'Paginación de resultados' });
    expect(within(nav).getByText('120 resultados')).toBeInTheDocument();
    expect(within(nav).getByText('Página 3 de 10')).toBeInTheDocument();
  });

  it('marca la página actual, deshabilita extremos y respeta disabled', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const { unmount } = render(
      <Pagination page={1} totalPages={5} onPageChange={onPageChange} />,
    );

    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled();
    expect(
      screen.getByRole('button', { current: 'page', name: 'Página 1' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    unmount();

    // Durante una carga, toda la navegación queda deshabilitada.
    render(<Pagination page={2} totalPages={4} disabled onPageChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Página 3' })).toBeDisabled();
  });

  it('recorta la ventana de números con puntos suspensivos', () => {
    render(<Pagination page={10} totalPages={20} onPageChange={vi.fn()} />);

    for (const pageNumber of [1, 9, 10, 11, 20]) {
      expect(
        screen.getByRole('button', { name: `Página ${pageNumber}` }),
      ).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Página 5' })).not.toBeInTheDocument();
    expect(screen.getAllByText('…')).toHaveLength(2);
  });

  it('ofrece el selector de límite cuando llega limits', async () => {
    const user = userEvent.setup();
    const onLimitChange = vi.fn();
    render(
      <Pagination
        page={1}
        totalPages={3}
        limit={20}
        limits={[10, 20, 50]}
        onPageChange={vi.fn()}
        onLimitChange={onLimitChange}
      />,
    );

    const select = screen.getByRole('combobox', { name: 'Resultados por página' });
    await user.selectOptions(select, '50');
    expect(onLimitChange).toHaveBeenCalledWith(50);
  });
});

describe('Tabs', () => {
  /** Pestañas de prueba para los tests controlados. */
  const buildTabs = () => [
    { id: 'a', label: 'Primera' },
    { id: 'b', label: 'Segunda' },
    { id: 'c', label: 'Tercera' },
  ];

  /** Arnes controlado: mantiene el `value` entre renders. */
  function Harness() {
    const [value, setValue] = useState('a');
    return (
      <Tabs label="Secciones" tabs={buildTabs()} value={value} onChange={setValue} />
    );
  }

  // Panel asociado + roving tabindex: solo la pestaña seleccionada es
  // parada de tabulación y el panel la nombra.
  it('asocia el panel con la pestaña activa y mantiene el tabindex móvil', () => {
    render(<Harness />);

    expect(
      screen.getByRole('tablist', { name: 'Secciones' }),
    ).toBeInTheDocument();
    const first = screen.getByRole('tab', { name: 'Primera' });
    const second = screen.getByRole('tab', { name: 'Segunda' });
    const third = screen.getByRole('tab', { name: 'Tercera' });

    const panel = screen.getByRole('tabpanel');
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(first).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveAttribute('aria-labelledby', first.id);
    // El panel es enfocable para que el teclado pueda recorrerlo.
    expect(panel).toHaveAttribute('tabindex', '0');

    expect(first).toHaveAttribute('tabindex', '0');
    expect(second).toHaveAttribute('tabindex', '-1');
    expect(third).toHaveAttribute('tabindex', '-1');
  });

  // Activación manual: las flechas solo mueven el foco (patrón APG).
  it('mueve el foco con las flechas sin seleccionar y envuelve en los extremos', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Tabs label="Secciones" tabs={buildTabs()} value="a" onChange={onChange} />,
    );

    const first = screen.getByRole('tab', { name: 'Primera' });
    const second = screen.getByRole('tab', { name: 'Segunda' });
    const third = screen.getByRole('tab', { name: 'Tercera' });

    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(second).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();

    await user.keyboard('{ArrowLeft}');
    expect(first).toHaveFocus();

    // Envuelve al final de la lista.
    await user.keyboard('{ArrowLeft}');
    expect(third).toHaveFocus();

    await user.keyboard('{Home}');
    expect(first).toHaveFocus();
    await user.keyboard('{End}');
    expect(third).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('selecciona con Enter y con clic (cambia el panel)', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const first = screen.getByRole('tab', { name: 'Primera' });
    const second = screen.getByRole('tab', { name: 'Segunda' });

    first.focus();
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'aria-labelledby',
      second.id,
    );

    await user.click(screen.getByRole('tab', { name: 'Tercera' }));
    expect(
      screen.getByRole('tab', { name: 'Tercera' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'aria-labelledby',
      screen.getByRole('tab', { name: 'Tercera' }).id,
    );
  });
});
