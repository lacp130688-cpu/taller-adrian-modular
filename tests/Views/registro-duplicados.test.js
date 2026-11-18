import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/**
 * Integración del registro público con el bloqueo por duplicado.
 *
 * El backend responde 409 POSIBLE_DUPLICADO cuando otra cuenta ya usa el
 * correo (misma parte local) o el teléfono. La respuesta pública NO lleva los
 * datos del cliente que ya existe: el frontend sólo puede mostrar el mensaje
 * y la indicación de qué hacer.
 */

const require = createRequire(import.meta.url);

const REGISTRO_HTML = readFileSync(require.resolve('../../Views/registro.html'), 'utf8');

const SCRIPTS = [
  '../../Views/js/api.js',
  '../../Views/js/reglas.js',
  '../../Views/js/registro.js'
];

function bodyDe(html) {
  const m = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return m ? m[1] : html;
}

function respuestaError(status, error) {
  return {
    ok: false,
    status,
    headers: { get: () => 'application/json' },
    json: async () => ({ success: false, error })
  };
}

function respuestaOk(data) {
  return {
    ok: true,
    status: 201,
    headers: { get: () => 'application/json' },
    json: async () => ({ success: true, data, message: 'Cliente registrado' })
  };
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

/**
 * jsdom NO implementa el named getter de HTMLFormElement: `form.nombre`
 * devuelve undefined aunque el input exista. Los navegadores SÍ lo hacen, y
 * js/registro.js lo usa (es la forma estándar de leer un control por su
 * name). Se completa el entorno de test en lugar de tocar el código de
 * producción, que ya es correcto.
 */
function completarNamedGetterDeFormulario() {
  for (const nombre of ['nombre', 'telefono', 'email', 'password', 'password2']) {
    if (nombre in HTMLFormElement.prototype) continue;
    Object.defineProperty(HTMLFormElement.prototype, nombre, {
      configurable: true,
      get() {
        return this.elements.namedItem(nombre);
      }
    });
  }
}

completarNamedGetterDeFormulario();

let llamadas;
let modoRespuesta;

beforeEach(() => {
  document.body.innerHTML = bodyDe(REGISTRO_HTML);

  for (const spec of SCRIPTS) {
    delete require.cache[require.resolve(spec)];
  }

  llamadas = [];
  modoRespuesta = 'duplicado';

  globalThis.fetch = vi.fn(async (url, init) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    const body = init && init.body ? JSON.parse(init.body) : null;
    llamadas.push({ path, method: (init && init.method) || 'GET', body });

    if (path === '/api/auth/register') {
      if (modoRespuesta === 'duplicado') {
        return respuestaError(409, {
          code: 'POSIBLE_DUPLICADO',
          message: 'Ya existe una cuenta con estos datos',
          details: ['Inicie sesión con la cuenta existente o comuníquese con el taller para asociar sus datos.']
        });
      }
      if (modoRespuesta === 'validacion') {
        return respuestaError(400, {
          code: 'BAD_REQUEST',
          message: 'No se pudo registrar el cliente',
          details: ['nombre: El nombre debe tener al menos dos palabras (nombre y apellido)']
        });
      }
      return respuestaOk({ email: body.email, id: 1, id_cliente: 1 });
    }
    return respuestaOk([]);
  });

  require('../../Views/js/api.js');
  require('../../Views/js/reglas.js');
  globalThis.API = window.API;
  globalThis.ReglasTaller = window.ReglasTaller;
  require('../../Views/js/registro.js');
});

afterEach(() => {
  vi.restoreAllMocks();
  delete window.API;
});

function llenarFormulario() {
  const form = document.getElementById('form-registro');
  form.nombre.value = 'Cocaure Pinta';
  form.telefono.value = '71234567';
  form.email.value = 'cocaure.pinta@example.com';
  form.password.value = 'secreto123';
  form.password2.value = 'secreto123';
}

describe('registro público: bloqueo por duplicado', () => {
  it('muestra el motivo y la salida, no sólo el código', async () => {
    llenarFormulario();
    document.getElementById('form-registro').requestSubmit();
    await settle();

    const alertas = document.getElementById('registro-alertas');
    expect(alertas.hidden).toBe(false);
    expect(alertas.textContent).toContain('Ya existe una cuenta con estos datos');
    expect(alertas.textContent).toContain('Inicie sesión con la cuenta existente');
  });

  it('no filtra ningún dato del cliente que ya existe', async () => {
    llenarFormulario();
    document.getElementById('form-registro').requestSubmit();
    await settle();

    const alertas = document.getElementById('registro-alertas');
    expect(alertas.textContent).not.toContain('cocaure@example.com');
    expect(alertas.textContent).not.toContain('Cocaure Pinto');
    expect(alertas.textContent).not.toContain('posibles_duplicados');
  });

  it('envía el alta al backend', async () => {
    llenarFormulario();
    document.getElementById('form-registro').requestSubmit();
    await settle();

    const registro = llamadas.filter((c) => c.path === '/api/auth/register');
    expect(registro).toHaveLength(1);
    expect(registro[0].body.email).toBe('cocaure.pinta@example.com');
  });

  it('muestra el motivo real de un 400, no sólo el mensaje genérico', async () => {
    modoRespuesta = 'validacion';
    llenarFormulario();
    document.getElementById('form-registro').requestSubmit();
    await settle();

    const alertas = document.getElementById('registro-alertas');
    expect(alertas.hidden).toBe(false);
    expect(alertas.textContent).toContain('No se pudo registrar el cliente');
    expect(alertas.textContent).toContain('al menos dos palabras');
  });

  it('un error normal se muestra como antes', async () => {
    modoRespuesta = 'ok';
    llenarFormulario();
    document.getElementById('form-registro').requestSubmit();
    await settle();

    const alertas = document.getElementById('registro-alertas');
    expect(alertas.textContent).toContain('Cuenta creada con éxito');
  });
});
