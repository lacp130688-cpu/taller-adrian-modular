import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const F = require('../../Views/js/core/format.js');

// Reproduce the real page load order: core/format.js first (exposed as
// window.App.Format), then citas-utils.js which delegates its pure keys to it.
const w = globalThis.window;
w.App = w.App || {};
w.App.Format = F;

require('../../Views/js/citas-utils.js');

const U = w.CitasUtils;

describe('CitasUtils <-> App.Format parity', () => {
  it('CitasUtils keeps its full public key set', () => {
    const expected = [
      'escapar',
      'hoyISO',
      'sumarDias',
      'fechaLegible',
      'aHoraLegible',
      'duracionLegible',
      'horasLegible',
      'etiquetaVehiculo',
      'badgeEstado',
      'citaFinalizada',
      'renderFranjas',
      'normalizarLista',
      'extraerFranjas',
      'getVehiculos',
      'getCitas',
      'getDisponibilidad',
      'descargarPdf'
    ];
    expect(Object.keys(U).sort()).toEqual([...expected].sort());
  });

  it('the 7 pure keys DELEGATE to App.Format (identity)', () => {
    for (const key of [
      'fechaLegible',
      'aHoraLegible',
      'duracionLegible',
      'horasLegible',
      'badgeEstado',
      'normalizarLista',
      'extraerFranjas'
    ]) {
      expect(U[key]).toBe(F[key]);
    }
    // escapar intentionally stays DOM-based in citas-utils.js (NOT the pure one).
    expect(U.escapar).not.toBe(F.escapar);
  });

  it('the 7 pure keys behave identically to App.Format', () => {
    const pure = [
      'fechaLegible',
      'aHoraLegible',
      'duracionLegible',
      'horasLegible',
      'badgeEstado',
      'normalizarLista',
      'extraerFranjas'
    ];
    const samples = [
      ['2025-01-02', 'no-date', '', null],
      ['09:00', '18:30 hs', ''],
      [60, 90, 240, 0],
      [2.5, 2, 0],
      ['Cancelada', 'Programada', '<x>', null]
    ];
    for (const key of pure) {
      for (const args of samples) {
        const out = args.map((a) => {
          try {
            return U[key](a);
          } catch (e) {
            return 'ERR:' + e.message;
          }
        });
        const ref = args.map((a) => {
          try {
            return F[key](a);
          } catch (e) {
            return 'ERR:' + e.message;
          }
        });
        expect(out).toEqual(ref);
      }
    }
  });

  it('DOM escapar matches pure escapar for &, <, >', () => {
    for (const s of ['&', '<', '>', '<a href="x">&y</a>', 'plain', '', null]) {
      expect(U.escapar(s)).toBe(F.escapar(s));
    }
  });
});
