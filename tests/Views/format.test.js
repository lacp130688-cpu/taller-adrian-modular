import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const F = require('../../Views/js/core/format.js');

describe('core/format', () => {
  it('exports all pure helpers as functions', () => {
    for (const name of [
      'escapar',
      'fechaLegible',
      'aHoraLegible',
      'duracionLegible',
      'horasLegible',
      'badgeEstado',
      'normalizarLista',
      'extraerFranjas'
    ]) {
      expect(typeof F[name]).toBe('function');
    }
  });

  it('duracionLegible mappings', () => {
    expect(F.duracionLegible(60)).toBe('1 h');
    expect(F.duracionLegible(90)).toBe('1 h 30 min');
    expect(F.duracionLegible(240)).toBe('4 h');
  });

  it('horasLegible mapping', () => {
    expect(F.horasLegible(2.5)).toBe('2 h 30 min');
    expect(F.horasLegible(2)).toBe('2 h');
  });

  it('escapar maps &, <, > (replace & first)', () => {
    expect(F.escapar('&')).toBe('&amp;');
    expect(F.escapar('<')).toBe('&lt;');
    expect(F.escapar('>')).toBe('&gt;');
    expect(F.escapar('<a href="x">&y</a>')).toBe('&lt;a href="x"&gt;&amp;y&lt;/a&gt;');
    expect(F.escapar(null)).toBe('');
  });

  it('badgeEstado renders with pure escaping (no DOM)', () => {
    expect(F.badgeEstado('Cancelada')).toBe(
      '<span class="badge bg-danger badge-estado">Cancelada</span>'
    );
    expect(F.badgeEstado('Programada')).toContain('bg-info text-dark');
    // Unknown estado falls back to bg-secondary and escapes raw text.
    expect(F.badgeEstado('<x>')).toBe(
      '<span class="badge bg-secondary badge-estado">&lt;x&gt;</span>'
    );
  });

  it('fechaLegible and aHoraLegible basic cases', () => {
    expect(F.fechaLegible('2025-01-02')).toBe('02/01/2025');
    expect(F.fechaLegible('')).toBe('');
    expect(F.aHoraLegible('09:00')).toBe('09:00 hs');
    expect(F.aHoraLegible('')).toBe('');
  });

  it('normalizarLista parity', () => {
    expect(F.normalizarLista([1, 2])).toEqual({ lista: [1, 2], meta: null });
    expect(F.normalizarLista({ data: [3], meta: { total: 1 } })).toEqual({
      lista: [3],
      meta: { total: 1 }
    });
    expect(F.normalizarLista(null)).toEqual({ lista: [], meta: null });
  });

  it('extraerFranjas parity', () => {
    expect(F.extraerFranjas([1, 2, 3])).toEqual([1, 2, 3]);
    expect(F.extraerFranjas({ franjas: [1] })).toEqual([1]);
    expect(F.extraerFranjas({ data: { franjas: [9] } })).toEqual([9]);
    expect(F.extraerFranjas(null)).toEqual([]);
  });

  it('browser branch sets window.App.Format (no CitasUtils shim)', () => {
    const src = readFileSync(
      require.resolve('../../Views/js/core/format.js'),
      'utf8'
    );
    // Simulate a browser <script>: a `self`/`globalThis` root but NO module.
    const fakeRoot = {};
    fakeRoot.self = fakeRoot;
    fakeRoot.globalThis = fakeRoot;
    const sandbox = { self: fakeRoot, globalThis: fakeRoot, console };
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { filename: 'format.js' });

    expect(typeof fakeRoot.App.Format.duracionLegible).toBe('function');
    expect(fakeRoot.App.Format.duracionLegible(60)).toBe('1 h');
    expect(fakeRoot.App.Format.escapar('<')).toBe('&lt;');
    // No CitasUtils shim: that global is owned by js/citas-utils.js.
    expect(fakeRoot.CitasUtils).toBeUndefined();
  });

  it('module is DOM-free: no document/window access at evaluation', () => {
    const path = require.resolve('../../Views/js/core/format.js');
    delete require.cache[path];
    const savedDocument = globalThis.document;
    const savedWindow = globalThis.window;
    try {
      delete globalThis.document;
      delete globalThis.window;
      const Fresh = require(path);
      expect(typeof Fresh.escapar).toBe('function');
      expect(Fresh.duracionLegible(60)).toBe('1 h');
    } finally {
      globalThis.document = savedDocument;
      globalThis.window = savedWindow;
      delete require.cache[path];
    }
  });
});
