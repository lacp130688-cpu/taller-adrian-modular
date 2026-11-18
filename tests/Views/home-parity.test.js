import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';

// Parity net for Work Unit D (home.js -> model/view/controller triad).
// Fixtures under tests/Views/fixtures/ were captured from the ORIGINAL
// Views/js/home.js through the REAL api.js transport in jsdom, so every
// assertion below is byte-for-byte against current production behavior.
// Fixture inputs deliberately exclude U+00A0 (known DOM-vs-pure escaper gap).

const require = createRequire(import.meta.url);

const MODEL = '../../Views/js/models/home-model.js';
const VIEW = '../../Views/js/views/home-view.js';
const CONTROLLER = '../../Views/js/controllers/home-controller.js';

const readSrc = (spec) => readFileSync(require.resolve(spec), 'utf8');

const fixture = (name) => readSrc(`./fixtures/home-${name}.html`);

const fixtureEmpty = fixture('empty');
const fixtureError = fixture('error');
const fixturePopulated = fixture('populated');

// Exact comment payload used at capture time (5 cards: delay wrap at %4,
// clamped ratings, missing name/date/comment, accents and HTML metacharacters).
const POPULATED = [
  { nombre_cliente: 'José & María', calificacion: 4, comentario: 'El taller <genial> & rápido. 100% recomendable', created_at: '2026-09-18T12:00:00Z' },
  { nombre_cliente: 'Ana Gómez', calificacion: '5', comentario: 'Atención excelente y precios justos.', created_at: '2026-10-01T12:00:00Z' },
  { nombre_cliente: undefined, calificacion: 7, comentario: null, created_at: undefined },
  { nombre_cliente: '  carla  ', calificacion: -2, comentario: 'Sin problemas.', created_at: '2026-06-30T12:00:00Z' },
  { nombre_cliente: 'Ñandú Test', calificacion: '3', comentario: 'Revisión OK.', created_at: '2026-10-07T12:00:00Z' }
];

const ERROR_MSG = 'No pudimos cargar los comentarios. Error de conexión con la base';

// Transport stub faithful to api.js: get(path) + datos({success,data} unwrap).
function makeAPI(getImpl) {
  const calls = [];
  return {
    calls,
    get(path) {
      calls.push(path);
      return getImpl(path);
    },
    datos(json) {
      if (json && typeof json === 'object' && json.success !== undefined && json.data !== undefined && json.data !== null) {
        return json.data;
      }
      return json;
    }
  };
}

// Re-running the controller IIFE reproduces a fresh page load (init() runs on load).
function loadController() {
  delete require.cache[require.resolve(CONTROLLER)];
  require(CONTROLLER);
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

let container;
let V;

beforeAll(() => {
  document.body.innerHTML = '<div id="contenedor-comentarios"></div>';
  container = document.getElementById('contenedor-comentarios');
  delete window.API;

  // Real page load order: core/format.js first, then the triad.
  const F = require('../../Views/js/core/format.js');
  window.App = window.App || {};
  window.App.Format = F;

  require(MODEL);
  require(VIEW);
  V = window.App.Home.View;
});

beforeEach(() => {
  container.innerHTML = '';
});

afterEach(() => {
  delete window.API;
});

describe('Home MVC parity vs captured home.js fixtures', () => {
  it('render(populated) is byte-identical to the captured production HTML', () => {
    V.render(POPULATED);
    expect(container.innerHTML).toBe(fixturePopulated);
  });

  it('render(empty list) is byte-identical to the captured production HTML', () => {
    V.render([]);
    expect(container.innerHTML).toBe(fixtureEmpty);
  });

  it('render(null/undefined) falls back to the same empty state', () => {
    V.render(null);
    expect(container.innerHTML).toBe(fixtureEmpty);
    V.render(undefined);
    expect(container.innerHTML).toBe(fixtureEmpty);
  });

  it('error(message) is byte-identical to the captured production HTML', () => {
    V.error(ERROR_MSG);
    expect(container.innerHTML).toBe(fixtureError);
  });
});

describe('Controller wiring (real index.html init path)', () => {
  it('init populated: Model -> View produces the captured HTML and requests only /api/comentarios', async () => {
    const api = makeAPI(() => Promise.resolve({ success: true, data: POPULATED, meta: { total: 5 } }));
    window.API = api;
    loadController();
    await settle();
    expect(api.calls).toEqual(['/api/comentarios?limit=8&offset=0']);
    expect(container.innerHTML).toBe(fixturePopulated);
  });

  it('init empty: same empty state as production', async () => {
    window.API = makeAPI(() => Promise.resolve({ success: true, data: [], meta: { total: 0 } }));
    loadController();
    await settle();
    expect(container.innerHTML).toBe(fixtureEmpty);
  });

  it('init error: same error state as production', async () => {
    window.API = makeAPI(() => Promise.reject(new Error('Error de conexión con la base')));
    loadController();
    await settle();
    expect(container.innerHTML).toBe(fixtureError);
  });

  it('init guard: without API it returns early and writes nothing (home.js:9-10)', async () => {
    container.innerHTML = 'SENTINEL';
    delete window.API;
    loadController();
    await settle();
    expect(container.innerHTML).toBe('SENTINEL');
  });
});

describe('Spec structure and contracts', () => {
  it('exposes window.App.Home.Model, View and Controller', () => {
    delete window.API;
    loadController(); // guard no-ops; still registers the namespace
    expect(window.App.Home.Model).toBeDefined();
    expect(typeof window.App.Home.Model.obtenerComentarios).toBe('function');
    expect(window.App.Home.View).toBeDefined();
    expect(window.App.Home.Controller).toBeDefined();
    expect(typeof window.App.Home.Controller.init).toBe('function');
  });

  it('View source performs no fetches and attaches no listeners', () => {
    const src = readSrc(VIEW);
    expect(src).not.toMatch(/\bfetch\s*\(/);
    expect(src).not.toContain('addEventListener');
  });

  it('Model source is DOM-free and transport-only', () => {
    const src = readSrc(MODEL);
    expect(src).not.toContain('document');
    expect(src).not.toContain('innerHTML');
    expect(src).not.toContain('addEventListener');
    expect(src).toContain("'/api/comentarios?limit=8&offset=0'");
    expect(src).not.toMatch(/\/api\/(?!comentarios)/);
  });

  it('Model loads and fetches with document undefined (DOM-free at runtime)', async () => {
    delete require.cache[require.resolve(MODEL)];
    const savedDocument = globalThis.document;
    try {
      delete globalThis.document;
      window.API = makeAPI(() => Promise.resolve({ success: true, data: [{ id: 1 }] }));
      require(MODEL);
      const lista = await window.App.Home.Model.obtenerComentarios();
      expect(Array.isArray(lista)).toBe(true);
      expect(lista).toEqual([{ id: 1 }]);
    } finally {
      globalThis.document = savedDocument;
      delete require.cache[require.resolve(MODEL)];
      require(MODEL);
    }
  });

  it('index.html loads config, api, main-site, core/format, model, view, controller in order without home.js', () => {
    const html = readSrc('../../Views/index.html');
    const expected = [
      'js/config.js',
      'js/api.js',
      'js/main-site.js',
      'js/core/format.js',
      'js/models/home-model.js',
      'js/views/home-view.js',
      'js/controllers/home-controller.js'
    ];
    let prev = -1;
    for (const tag of expected) {
      const idx = html.indexOf(`src="${tag}"`);
      expect(idx, `missing <script src="${tag}">`).toBeGreaterThan(-1);
      expect(idx, `<script src="${tag}"> out of order`).toBeGreaterThan(prev);
      prev = idx;
    }
    expect(html).not.toMatch(/<script[^>]*src="js\/home\.js"/);
  });
});
