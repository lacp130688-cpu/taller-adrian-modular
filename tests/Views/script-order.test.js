import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const path = (rel) => fileURLToPath(new URL(rel, import.meta.url));

// citas-utils.js reads App.Format at load time, so format.js must load first.
const pages = ['../../Views/admin.html', '../../Views/citas.html', '../../Views/mis-citas.html'];

describe('script order: core/format.js before citas-utils.js', () => {
  for (const page of pages) {
    it(`loads format.js before citas-utils.js in ${page}`, () => {
      const html = readFileSync(path(page), 'utf8');
      const formatIdx = html.indexOf('js/core/format.js');
      const utilsIdx = html.indexOf('js/citas-utils.js');
      expect(formatIdx).toBeGreaterThan(-1);
      expect(utilsIdx).toBeGreaterThan(-1);
      expect(formatIdx).toBeLessThan(utilsIdx);
    });
  }
});

// core/duplicados.js resuelve App.Format AL CARGARSE (delega el escape), así
// que format.js tiene que estar antes. Igual que citas-utils.js.
describe('script order: core/format.js before core/duplicados.js', () => {
  for (const page of ['../../Views/admin.html']) {
    it(`loads format.js before duplicados.js in ${page}`, () => {
      const html = readFileSync(path(page), 'utf8');
      const formatIdx = html.indexOf('js/core/format.js');
      const dupIdx = html.indexOf('js/core/duplicados.js');
      expect(formatIdx).toBeGreaterThan(-1);
      expect(dupIdx).toBeGreaterThan(-1);
      expect(formatIdx).toBeLessThan(dupIdx);
    });
  }
});
