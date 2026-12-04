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
  // Card es contenedor y no landmark: evita banner/contentinfo duplicados.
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

    // El título por defecto es h3; con titleAs se encaja en otra jerarquía.
    expect(screen.getByRole('heading', { level: 3, name: 'Resumen' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'KPIs' })).toBeInTheDocument();
    expect(screen.getByText('Contenido de la tarjeta')).toBeInTheDocument();
    // El pie también se pinta dentro de la superficie de la tarjeta.
    expect(screen.getByText('Actualizado hoy')).toBeInTheDocument();

    // Los `<div>` interiores no deben convertirse en banner/contentinfo.
    expect(screen.queryAllByRole('banner')).toHaveLength(0);
    expect(screen.queryAllByRole('contentinfo')).toHaveLength(0);
  });
});

describe('Badge', () => {
  // La variante se comunica con texto e icono, nunca solo con color.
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
    // La variante se aplica como clase del módulo CSS, no con estilos en línea.
    expect(success.className).toMatch(/variant-success/);
    expect(danger.className).toMatch(/variant-danger/);
    expect(success.className).not.toEqual(danger.className);

    const neutral = screen.getByText('Portal 3');
    expect(neutral.className).toMatch(/variant-neutral/);
    // El punto decorativo se oculta a los lectores de pantalla.
    expect(neutral.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Alert', () => {
  // danger anuncia de inmediato (role=alert); el resto es polite (role=status).
  it('usa role="alert" para danger y role="status" para el resto', () => {
    render(
      <>
        <Alert variant="danger" title="No se pudo guardar">
          Inténtalo de nuevo en unos minutos.
        </Alert>
        <Alert variant="info">Solo información.</Alert>
      </>
    );

    // getByRole('alert') solo encontra la variante danger; la otra es role=status.
    const error = screen.getByRole('alert');
    expect(error).toHaveTextContent('No se pudo guardar');
    expect(error).toHaveTextContent('Inténtalo de nuevo en unos minutos.');
    // El icono es decorativo: el texto ya describe el estado.
    expect(error.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    expect(screen.getByRole('status')).toHaveTextContent('Solo información.');
  });
});

describe('Avatar', () => {
  // Las iniciales son decorativas: el nombre accesible lo aporta el alt.
  it('saca iniciales, es decorativo y respeta el tamaño', () => {
    render(
      <>
        <Avatar name="Ana Prueba" />
        <Avatar name="carlos ruiz" size="lg" />
        <Avatar name="   " />
      </>
    );

    // Iniciales extraídas del nombre completo "Ana Prueba".
    const iniciales = screen.getByText('AP');
    expect(iniciales).toHaveAttribute('aria-hidden', 'true');

    const grande = screen.getByText('CR');
    expect(grande.className).toMatch(/size-lg/);

    // Sin nombre utilizable se muestra un marcador de reserva.
    expect(screen.getByText('?')).toBeInTheDocument();
  });
});

describe('StatCard', () => {
  // Unidad y tendencia quedan en texto, no solo en la barra de color.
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
    // El valor va en texto plano para que pueda leerse y copiarse.
    expect(screen.getByText('7')).toBeInTheDocument();
    // La unidad acompaña al valor, no se codifica solo en el estilo.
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
  // Teclado: el foco abre, aria-describedby la asocia y Escape la cierra.
  it('aparece al enfocar, se asocia con aria-describedby y Escape lo cierra', async () => {
    render(
      <Tooltip content="Ayuda del campo">
        <button type="button">¿Qué es esto?</button>
      </Tooltip>
    );

    const trigger = screen.getByRole('button', { name: '¿Qué es esto?' });
    // Antes de interactuar no hay tooltip en el DOM.
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Navegación por teclado: con Tab el foco llega al disparador.
    await userEvent.tab();
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('Ayuda del campo');
    // La descripción queda asociada al disparador para lectores de pantalla.
    expect(trigger).toHaveAttribute('aria-describedby', tooltip.id);

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  // Ratón: aparece al entrar y desaparece al salir del disparador.
  it('aparece con el ratón y desaparece al salir el puntero', async () => {
    render(
      <Tooltip content="Detalle" placement="bottom">
        <button type="button">Ver</button>
      </Tooltip>
    );

    const trigger = screen.getByRole('button', { name: 'Ver' });
    // Entrada del puntero sobre el disparador.
    await userEvent.hover(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Detalle');

    // Al salir se retira, sin dejar el tooltip huérfano en el DOM.
    await userEvent.unhover(trigger);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  // Tooltip reutilizable sobre cualquier elemento del kit (aquí, Button).
  it('funciona sobre un Button del kit sin romper su contrato', async () => {
    render(
      <Tooltip content="Guarda los cambios">
        <Button variant="secondary">Guardar</Button>
      </Tooltip>
    );

    // Se usa el Button real del kit, no un botón improvisado.
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toHaveAttribute('type', 'button');

    await userEvent.hover(button);
    const tooltip = screen.getByRole('tooltip');
    expect(button).toHaveAttribute('aria-describedby', tooltip.id);
  });
});
