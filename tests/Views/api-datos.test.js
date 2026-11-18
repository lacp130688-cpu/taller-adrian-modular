import { createRequire } from 'node:module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const require = createRequire(import.meta.url);

// js/api.js se carga como <script> en el navegador: asigna window.API.
// En Node hay que Requirearlo para que se ejecute.
require('../../Views/js/api.js');

const API = globalThis.window.API;

/** Construye una respuesta fetch() con el cuerpo de error del backend. */
function respuestaError(status, error) {
  return {
    ok: false,
    status,
    headers: { get: () => 'application/json' },
    json: async () => ({ success: false, error })
  };
}

describe('js/api.js: el error conserva el payload `datos`', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('expone los posibles duplicados que devuelve el backend', async () => {
    const candidatos = [
      { id: 7, nombre: 'Cocaure Pinto', email: 'cocaure@example.com', telefono: '71234567', senales: ['email_local'] }
    ];
    globalThis.fetch.mockResolvedValue(
      respuestaError(409, {
        code: 'POSIBLE_DUPLICADO',
        message: 'Posible cliente duplicado',
        details: ['Ya existe un cliente con datos similares.'],
        datos: { posibles_duplicados: candidatos }
      })
    );

    const err = await API.post('/api/clientes', { nombre: 'Cocaure Pinta' }, { token: true }).catch((e) => e);

    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(409);
    expect(err.code).toBe('POSIBLE_DUPLICADO');
    expect(err.details).toEqual(['Ya existe un cliente con datos similares.']);
    expect(err.datos.posibles_duplicados).toEqual(candidatos);
  });

  it('deja `datos` en null cuando el error no trae payload', async () => {
    globalThis.fetch.mockResolvedValue(
      respuestaError(409, {
        code: 'CONFLICT',
        message: 'El correo electrónico ya está registrado',
        details: ['Ya existe un cliente con el correo a@b.com.']
      })
    );

    const err = await API.post('/api/clientes', { nombre: 'Cocaure Pinta' }, { token: true }).catch((e) => e);

    expect(err.code).toBe('CONFLICT');
    expect(err.datos).toBe(null);
  });

  it('deja `datos` en null en un error sin envoltorio `error`', async () => {
    globalThis.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      headers: { get: () => 'text/plain' },
      json: async () => ({})
    });

    const err = await API.post('/api/clientes', { nombre: 'Cocaure Pinta' }, { token: true }).catch((e) => e);

    expect(err.status).toBe(500);
    expect(err.datos).toBe(null);
  });

  it('no rompe el caso de éxito', async () => {
    globalThis.fetch.mockResolvedValue({
      ok: true,
      status: 201,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { id: 3 }, message: 'Cliente creado.' })
    });

    const data = await API.post('/api/clientes', { nombre: 'Cocaure Pinta' }, { token: true });

    expect(data.id).toBe(3);
  });
});
