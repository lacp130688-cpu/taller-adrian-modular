import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/**
 * Integración del panel de clientes con el aviso de duplicados.
 *
 * Se carga el DOM REAL de Views/admin.html y el admin.js REAL, con el
 * fetch simulado. Se prueba el camino completo: alta -> 409 con candidatos ->
 * aviso -> "Crear igual" -> reintento con `forzar: true`.
 */

const require = createRequire(import.meta.url);

const ADMIN_HTML = readFileSync(require.resolve('../../Views/admin.html'), 'utf8');

// Orden real de carga de la página (admin.html).
const SCRIPTS = [
  '../../Views/js/api.js',
  '../../Views/js/core/format.js',
  '../../Views/js/core/duplicados.js',
  '../../Views/js/citas-utils.js',
  '../../Views/js/reglas.js',
  '../../Views/js/admin.js'
];

function bodyDe(html) {
  const m = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return m ? m[1] : html;
}

function respuestaOk(data) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => ({ success: true, data: data === undefined ? [] : data, message: 'ok' })
  };
}

function respuestaError(status, error) {
  return {
    ok: false,
    status,
    headers: { get: () => 'application/json' },
    json: async () => ({ success: false, error })
  };
}

const CANDIDATO = {
  id: 7,
  nombre: 'Cocaure Pinto',
  email: 'cocaure@example.com',
  telefono: '71234567',
  senales: ['email_local', 'nombre_similar']
};

const ERROR_DUPLICADO = {
  code: 'POSIBLE_DUPLICADO',
  message: 'Posible cliente duplicado',
  details: ["Ya existe un cliente con datos similares. Revise la lista de posibles duplicados y cree el cliente con 'forzar' si se trata de una persona distinta."],
  datos: { posibles_duplicados: [CANDIDATO] }
};

let llamadas;
let modoRespuesta;

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

function cargarAdmin() {
  for (const spec of SCRIPTS) {
    delete require.cache[require.resolve(spec)];
  }

  require('../../Views/js/api.js');

  // En el navegador globalThis === window. Bajo vitest-jsdom son DOS objetos
  // distintos, así que hay que replicar a mano lo que hace la página real:
  // los módulos CommonJS no se auto-registran en window.App (toman la rama
  // `module.exports`), y admin.js lee API / App / ReglasTaller sin prefijo.
  window.App = window.App || {};
  window.App.Format = require('../../Views/js/core/format.js');
  window.App.Duplicados = require('../../Views/js/core/duplicados.js');

  require('../../Views/js/citas-utils.js');
  require('../../Views/js/reglas.js');

  globalThis.API = window.API;
  globalThis.App = window.App;
  globalThis.ReglasTaller = window.ReglasTaller;

  require('../../Views/js/admin.js');
}

function posteosAClientes() {
  return llamadas.filter((c) => c.path === '/api/clientes' && c.method === 'POST');
}

function llenarFormulario() {
  document.getElementById('cliente-nombre').value = 'Cocaure Pinta';
  document.getElementById('cliente-telefono').value = '71234567';
  document.getElementById('cliente-email').value = 'cocaure.pinta@example.com';
  document.getElementById('cliente-direccion').value = '';
}

beforeEach(() => {
  document.body.innerHTML = bodyDe(ADMIN_HTML);

  window.localStorage.setItem('taller_token', 'token-de-prueba');
  window.localStorage.setItem('taller_role', 'ADMIN');
  delete window.App;

  llamadas = [];
  modoRespuesta = 'duplicado';

  globalThis.fetch = vi.fn(async (url, init) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    const method = (init && init.method) || 'GET';
    const body = init && init.body ? JSON.parse(init.body) : null;
    llamadas.push({ path, method, body });

    if (path === '/api/auth/me') return respuestaOk({ role: 'ADMIN' });

    if (path === '/api/clientes' && method === 'POST') {
      if (modoRespuesta === 'duplicado' && !(body && body.forzar === true)) {
        return respuestaError(409, ERROR_DUPLICADO);
      }
      if (modoRespuesta === 'conflicto') {
        return respuestaError(409, {
          code: 'CONFLICT',
          message: 'El correo electrónico ya está registrado',
          details: ['Ya existe un cliente con el correo cocaure.pinta@example.com.']
        });
      }
      return respuestaOk({ id: 42 });
    }

    return respuestaOk([]);
  });

  cargarAdmin();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete window.API;
  delete window.App;
});

describe('admin: alta de cliente con posibles duplicados', () => {
  it('muestra el aviso con los candidatos y la señal legible', async () => {
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    const panel = document.getElementById('cliente-duplicados');
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain('Posibles clientes duplicados');
    expect(panel.textContent).toContain('Cocaure Pinto');
    expect(panel.textContent).toContain('cocaure@example.com');
    expect(panel.textContent).toContain('71234567');
    expect(panel.textContent).toContain('Mismo correo');
    expect(panel.textContent).toContain('Nombre parecido');
    expect(panel.textContent).not.toContain('email_local');
  });

  it('el aviso NO se muestra como error de validación', async () => {
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    const errores = document.querySelector('#form-cliente .modal-alertas');
    expect(errores.hidden).toBe(true);
    expect(errores.textContent.trim()).toBe('');
  });

  it('el primer POST no lleva `forzar`', async () => {
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    const posteos = posteosAClientes();
    expect(posteos).toHaveLength(1);
    expect(posteos[0].body.forzar).toBeUndefined();
    expect(posteos[0].body.nombre).toBe('Cocaure Pinta');
  });

  it('"Crear igual" reintenta el alta con `forzar: true`', async () => {
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    const boton = document.querySelector('#cliente-duplicados [data-accion="forzar-duplicado"]');
    expect(boton).not.toBeNull();
    boton.click();
    await settle();

    const posteos = posteosAClientes();
    expect(posteos).toHaveLength(2);
    expect(posteos[0].body.forzar).toBeUndefined();
    expect(posteos[1].body.forzar).toBe(true);
    expect(posteos[1].body.nombre).toBe('Cocaure Pinta');
    expect(posteos[1].body.telefono).toBe('71234567');
  });

  it('"Crear igual" avisa que el cliente quedó creado', async () => {
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    document.querySelector('#cliente-duplicados [data-accion="forzar-duplicado"]').click();
    await settle();

    const avisos = document.getElementById('clientes-alertas');
    expect(avisos.textContent).toContain('Cliente creado.');
  });

  it('"Descartar" cierra el aviso sin volver a enviar el alta', async () => {
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    document.querySelector('#cliente-duplicados [data-accion="descartar-duplicados"]').click();
    await settle();

    const panel = document.getElementById('cliente-duplicados');
    expect(panel.hidden).toBe(true);
    expect(panel.textContent.trim()).toBe('');
    expect(posteosAClientes()).toHaveLength(1);
  });

  it('un error que NO es de duplicados sigue yendo a la caja de errores', async () => {
    modoRespuesta = 'conflicto';
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    const panel = document.getElementById('cliente-duplicados');
    expect(panel.hidden).toBe(true);

    const errores = document.querySelector('#form-cliente .modal-alertas');
    expect(errores.hidden).toBe(false);
    expect(errores.textContent).toContain('El correo electrónico ya está registrado');
  });

  it('sin duplicados el alta es normal y no muestra el aviso', async () => {
    modoRespuesta = 'ok';
    llenarFormulario();
    document.getElementById('form-cliente').requestSubmit();
    await settle();

    const panel = document.getElementById('cliente-duplicados');
    expect(panel.hidden).toBe(true);
    expect(posteosAClientes()).toHaveLength(1);
    expect(document.getElementById('clientes-alertas').textContent).toContain('Cliente creado.');
  });
});
