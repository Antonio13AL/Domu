import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Alert from '../src/components/ui/Alert.jsx';
import Avatar from '../src/components/ui/Avatar.jsx';
import Badge from '../src/components/ui/Badge.jsx';
import Button from '../src/components/ui/Button.jsx';
import Card from '../src/components/ui/Card.jsx';
import StatCard from '../src/components/ui/StatCard.jsx';
import Tooltip from '../src/components/ui/Tooltip.jsx';

/**
 * Superficies y datos del kit UI: `Card`, `Badge`, `Alert`,
 * `Avatar`, `StatCard` y `Tooltip`.
 */

describe('Card', () => {
  it('renderiza título, contenido y pie sin duplicar landmarks de página', () => {
    render(
      <>
        <Card title="Resumen" footer="Actualizado hoy">
          <p>Contenido de la tarjeta</p>
        </Card>
        <Card title="KPIs" titleAs="h2">
          <p>Otro contenido</p>
        </Card>
      </>
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Resumen' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'KPIs' })).toBeInTheDocument();
    expect(screen.getByText('Contenido de la tarjeta')).toBeInTheDocument();
    expect(screen.getByText('Actualizado hoy')).toBeInTheDocument();

    // Los `<div>` interiores no deben convertirse en banner/contentinfo.
    expect(screen.queryAllByRole('banner')).toHaveLength(0);
    expect(screen.queryAllByRole('contentinfo')).toHaveLength(0);
  });
});

describe('Badge', () => {
  it('aplica la variante semántica y mantiene el texto visible', () => {
    render(
      <>
        <Badge variant="success">Resuelta</Badge>
        <Badge variant="danger">Rechazada</Badge>
        <Badge variant="neutral" dot>
          Portal 3
        </Badge>
      </>
    );

    const success = screen.getByText('Resuelta');
    const danger = screen.getByText('Rechazada');
    expect(success.className).toMatch(/variant-success/);
    expect(danger.className).toMatch(/variant-danger/);
    expect(success.className).not.toEqual(danger.className);

    const neutral = screen.getByText('Portal 3');
    expect(neutral.className).toMatch(/variant-neutral/);
    expect(neutral.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Alert', () => {
  it('usa role="alert" para danger y role="status" para el resto', () => {
    render(
      <>
        <Alert variant="danger" title="No se pudo guardar">
          Inténtalo de nuevo en unos minutos.
        </Alert>
        <Alert variant="info">Solo información.</Alert>
      </>
    );

    const error = screen.getByRole('alert');
    expect(error).toHaveTextContent('No se pudo guardar');
    expect(error).toHaveTextContent('Inténtalo de nuevo en unos minutos.');
    expect(error.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    expect(screen.getByRole('status')).toHaveTextContent('Solo información.');
  });
});

describe('Avatar', () => {
  it('saca iniciales, es decorativo y respeta el tamaño', () => {
    render(
      <>
        <Avatar name="Ana Prueba" />
        <Avatar name="carlos ruiz" size="lg" />
        <Avatar name="   " />
      </>
    );

    const iniciales = screen.getByText('AP');
    expect(iniciales).toHaveAttribute('aria-hidden', 'true');

    const grande = screen.getByText('CR');
    expect(grande.className).toMatch(/size-lg/);

    expect(screen.getByText('?')).toBeInTheDocument();
  });
});

describe('StatCard', () => {
  it('muestra etiqueta, valor con unidad, tendencia con texto y contexto', () => {
    const { rerender } = render(
      <StatCard
        label="Incidencias abiertas"
        value={7}
        unit="unidades"
        trend="up"
        trendLabel="+2 desde ayer"
        context="en las últimas 24 h"
      />
    );

    expect(screen.getByText('Incidencias abiertas')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('unidades')).toBeInTheDocument();
    const tendencia = screen.getByText('+2 desde ayer');
    expect(tendencia).toBeInTheDocument();
    expect(tendencia.previousElementSibling.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(screen.getByText('en las últimas 24 h')).toBeInTheDocument();

    // Sin `trendLabel` no se pinta la fila (nunca tendencia muda).
    rerender(<StatCard label="Otra métrica" value={3} trend="up" />);
    expect(screen.queryByText('Otra métrica')).toBeInTheDocument();
    expect(document.querySelector('svg')).toBeNull();
  });
});

describe('Tooltip', () => {
  it('aparece al enfocar, se asocia con aria-describedby y Escape lo cierra', async () => {
    render(
      <Tooltip content="Ayuda del campo">
        <button type="button">¿Qué es esto?</button>
      </Tooltip>
    );

    const trigger = screen.getByRole('button', { name: '¿Qué es esto?' });
    expect(screen.queryByRole('tooltip')).toBeNull();

    await userEvent.tab();
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('Ayuda del campo');
    expect(trigger).toHaveAttribute('aria-describedby', tooltip.id);

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('aparece con el ratón y desaparece al salir el puntero', async () => {
    render(
      <Tooltip content="Detalle" placement="bottom">
        <button type="button">Ver</button>
      </Tooltip>
    );

    const trigger = screen.getByRole('button', { name: 'Ver' });
    await userEvent.hover(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Detalle');

    await userEvent.unhover(trigger);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('funciona sobre un Button del kit sin romper su contrato', async () => {
    render(
      <Tooltip content="Guarda los cambios">
        <Button variant="secondary">Guardar</Button>
      </Tooltip>
    );

    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toHaveAttribute('type', 'button');

    await userEvent.hover(button);
    const tooltip = screen.getByRole('tooltip');
    expect(button).toHaveAttribute('aria-describedby', tooltip.id);
  });
});
