import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Tests de cierre del kit de componentes UI.
 *
 * No repiten los tests de comportamiento (viven en `formPrimitives`,
 * `uiSurfaces`, `tabularData`, `overlays` y `feedback`): aquí se
 * auditan los invariantes estructurales del propio directorio
 * `src/components/ui/` — inventario completo, documentación JSDoc,
 * CSS Modules con tokens y accesibilidad estática de los iconos.
 *
 * Rutas relativas al cwd (Vitest se ejecuta desde `frontend/`): en
 * jsdom `import.meta.url` no tiene esquema `file:`.
 */

const UI_DIR = join(process.cwd(), 'src', 'components', 'ui');
const INDEX_CSS = join(process.cwd(), 'src', 'index.css');

/** Inventario exacto (23 componentes). */
const KIT = [
  'Alert',
  'Avatar',
  'Badge',
  'Button',
  'Card',
  'Checkbox',
  'ConfirmDialog',
  'DataTable',
  'Drawer',
  'EmptyState',
  'ErrorState',
  'FormField',
  'IconButton',
  'Input',
  'Modal',
  'Pagination',
  'Select',
  'Skeleton',
  'StatCard',
  'Tabs',
  'Textarea',
  'Toast',
  'Tooltip',
];

/** Elimina los comentarios CSS (también multilínea) del texto. */
function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

describe('Inventario del kit', () => {
  // El DoD lista los 23: ni falta ninguno ni sobra ninguno.
  it('el directorio ui/ contiene exactamente los 23 componentes con su CSS', () => {
    const jsxFiles = readdirSync(UI_DIR).filter((f) => f.endsWith('.jsx'));
    const fromDisk = jsxFiles.map((f) => f.replace(/\.jsx$/, '')).sort();

    expect(fromDisk).toEqual([...KIT].sort());
  });

  // Cada componente existe con su módulo de estilos emparejado.
  it.each(KIT)('%s tiene su %s.module.css', (name) => {
    expect(existsSync(`${UI_DIR}/${name}.module.css`)).toBe(true);
  });

  // El fichero residual de la fase de migración ya está eliminado.
  it('no queda CardComponent.jsx ni referencias a él en el código', () => {
    expect(existsSync(join(UI_DIR, '..', 'CardComponent.jsx'))).toBe(false);

    const sources = [
      ...readdirSync(UI_DIR).map((f) => join(UI_DIR, f)),
      join(process.cwd(), 'src', 'App.jsx'),
    ];
    const mentions = sources.filter((file) =>
      readFileSync(file, 'utf8').includes('CardComponent'),
    );
    expect(mentions).toEqual([]);
  });
});

describe('Documentación JSDoc del kit', () => {
  // JSDoc en español con contrato de props y retorno, previo al export.
  it.each(KIT)(
    '%s exporta por defecto y documenta @param y @returns',
    (name) => {
      const source = readFileSync(`${UI_DIR}/${name}.jsx`, 'utf8');

      expect(source).toMatch(/export default function/);
      expect(source).toMatch(/\/\*\*[\s\S]*@param[\s\S]*\*\//);
      expect(source).toMatch(/@returns/);
    },
  );

  // Import dinámico: el módulo carga y expone un componente válido.
  it.each(KIT)('%s carga y exporta una función de componente', async (name) => {
    const mod = await import(`../src/components/ui/${name}.jsx`);
    expect(typeof mod.default).toBe('function');
  });
});

describe('CSS Modules del kit', () => {
  // Sin `!important` (solo se tolera en utilidades globales de a11y).
  it('ningún módulo de estilos usa !important', () => {
    const cssFiles = readdirSync(UI_DIR).filter((f) => f.endsWith('.module.css'));

    for (const file of cssFiles) {
      const css = stripCssComments(readFileSync(`${UI_DIR}/${file}`, 'utf8'));
      expect(css, `${file} contiene !important`).not.toContain('!important');
    }
  });

  // Todo token usado en el kit debe estar definido en index.css.
  it('todos los var(--token) usados existen en index.css', () => {
    const indexCss = stripCssComments(readFileSync(INDEX_CSS, 'utf8'));
    const defined = new Set(
      [...indexCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]),
    );

    const cssFiles = readdirSync(UI_DIR).filter((f) => f.endsWith('.module.css'));
    for (const file of cssFiles) {
      const css = stripCssComments(readFileSync(`${UI_DIR}/${file}`, 'utf8'));
      const used = [...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]);

      for (const token of used) {
        expect(defined.has(token), `${file} usa ${token} sin definir`).toBe(true);
      }
    }
  });

  // Sin colores literales: todo el colorado pasa por tokens de index.css.
  it('ningún módulo define colores hexadecimales literales', () => {
    const cssFiles = readdirSync(UI_DIR).filter((f) => f.endsWith('.module.css'));

    for (const file of cssFiles) {
      const css = stripCssComments(readFileSync(`${UI_DIR}/${file}`, 'utf8'));
      const literals = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
      expect(literals, `${file} tiene colores literales`).toEqual([]);
    }
  });
});

describe('Accesibilidad estática del kit', () => {
  // SVG decorativo: sin nombre accesible que contamine el del control.
  it('todo <svg> de ui/ lleva aria-hidden', () => {
    const jsxFiles = readdirSync(UI_DIR).filter((f) => f.endsWith('.jsx'));

    for (const file of jsxFiles) {
      const source = readFileSync(`${UI_DIR}/${file}`, 'utf8');
      const tags = source.match(/<svg[\s\S]*?>/g) ?? [];

      for (const tag of tags) {
        expect(tag, `${file} tiene un svg sin aria-hidden`).toContain(
          'aria-hidden',
        );
      }
    }
  });

  // Sin `fetch` directo ni HTML inyectado: todo pasa por api/client.js.
  it('ui/ no llama a fetch ni usa dangerouslySetInnerHTML', () => {
    const jsxFiles = readdirSync(UI_DIR).filter((f) => f.endsWith('.jsx'));

    for (const file of jsxFiles) {
      const source = readFileSync(`${UI_DIR}/${file}`, 'utf8');
      expect(source, `${file} contiene fetch(`).not.toMatch(/\bfetch\s*\(/);
      expect(source, `${file} inyecta HTML`).not.toContain(
        'dangerouslySetInnerHTML',
      );
    }
  });
});
