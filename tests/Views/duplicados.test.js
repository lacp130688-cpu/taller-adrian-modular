import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);

// Reproduce the real page load order: core/format.js first (it exposes
// window.App.Format), then core/duplicados.js, which delegates the escaping
// to it.
const w = globalThis.window;
w.App = w.App || {};
w.App.Format = require('../../Views/js/core/format.js');

const D = require('../../Views/js/core/duplicados.js');

describe('App.Duplicados <-> App.Format parity', () => {
  it('escapar DELEGATES to App.Format.escapar (identity)', () => {
    expect(D.escapar).toBe(w.App.Format.escapar);
  });

  it('the delegated escaping behaves identically to App.Format.escapar', () => {
    const samples = ['&', '<', '>', '<a href="x">&y</a>', 'plain', '', null, undefined];
    for (const s of samples) {
      expect(D.escapar(s)).toBe(w.App.Format.escapar(s));
    }
  });
});

describe('etiquetaSenales', () => {
  it('translates the backend signals into readable labels', () => {
    expect(D.etiquetaSenales(['email_local'])).toBe('Mismo correo');
    expect(D.etiquetaSenales(['telefono'])).toBe('Mismo teléfono');
    expect(D.etiquetaSenales(['nombre_similar'])).toBe('Nombre parecido');
  });

  it('joins several signals in order', () => {
    expect(D.etiquetaSenales(['email_local', 'telefono', 'nombre_similar'])).toBe(
      'Mismo correo, Mismo teléfono, Nombre parecido'
    );
  });

  it('returns a dash when there is no signal', () => {
    expect(D.etiquetaSenales([])).toBe('—');
    expect(D.etiquetaSenales(null)).toBe('—');
  });

  it('falls back to the raw signal when it is not a known one', () => {
    expect(D.etiquetaSenales(['inventada'])).toBe('inventada');
  });
});

describe('panelDuplicados', () => {
  const candidatos = [
    { id: 7, nombre: 'Cocaure Pinto', email: 'cocaure@example.com', telefono: '71234567', senales: ['email_local'] },
    { id: 9, nombre: 'Cocaure Pinta', email: null, telefono: null, senales: ['nombre_similar'] }
  ];

  it('renders one row per candidate', () => {
    const html = D.panelDuplicados(candidatos, 'Posible cliente duplicado');
    // Cada fila de datos tiene 4 celdas; la fila del encabezado no cuenta.
    expect((html.match(/<td>/g) || []).length).toBe(8);
    expect(html).toContain('Cocaure Pinto');
    expect(html).toContain('cocaure@example.com');
    expect(html).toContain('71234567');
    expect(html).toContain('Cocaure Pinta');
  });

  it('shows the readable label of every signal', () => {
    const html = D.panelDuplicados(candidatos, 'Posible cliente duplicado');
    expect(html).toContain('Mismo correo');
    expect(html).toContain('Nombre parecido');
    expect(html).not.toContain('email_local');
    expect(html).not.toContain('nombre_similar');
  });

  it('keeps the backend message', () => {
    const html = D.panelDuplicados(candidatos, 'Ya existe un cliente con datos similares.');
    expect(html).toContain('Ya existe un cliente con datos similares.');
  });

  it('offers both the discard and the force buttons', () => {
    const html = D.panelDuplicados(candidatos, 'Posible cliente duplicado');
    expect(html).toContain('data-accion="descartar-duplicados"');
    expect(html).toContain('data-accion="forzar-duplicado"');
    expect(html).toContain('Crear igual');
  });

  it('does NOT offer the force button when there is no candidate list', () => {
    const html = D.panelDuplicados([], 'Posible cliente duplicado');
    expect(html).not.toContain('data-accion="forzar-duplicado"');
    expect(html).toContain('Revise los clientes ya cargados');
  });

  it('escapes the data coming from the server', () => {
    const html = D.panelDuplicados(
      [{ id: 1, nombre: '<img src=x onerror=alert(1)>', email: 'a&b@c.com', telefono: null, senales: ['nombre_similar'] }],
      'Posible <cliente> duplicado'
    );
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('a&amp;b@c.com');
    expect(html).toContain('Posible &lt;cliente&gt; duplicado');
  });

  it('tolerates a missing or malformed candidate list', () => {
    expect(D.panelDuplicados(null, 'x')).toContain('Revise los clientes ya cargados');
    expect(D.panelDuplicados(undefined, 'x')).toContain('Revise los clientes ya cargados');
    expect(D.panelDuplicados([{}], 'x')).toContain('—');
  });
});
