import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);

// `require.resolve` da la ruta absoluta relativa a ESTE archivo, sin depender
// del cwd con el que se lanzo vitest.
const html = readFileSync(require.resolve('../../Views/admin.html'), 'utf8');
const apiTypes = readFileSync(
  require.resolve('../../infrastructure/persistence/types/api.ts'),
  'utf8'
);

// El navegador carga js/reglas.js como <script>: el IIFE deja la regla en
// globalThis.ReglasTaller, que es lo mismo que ve el panel.
require('../../Views/js/reglas.js');
const Reglas = globalThis.ReglasTaller;

/** El bloque de apertura de la etiqueta con ese `id`. */
const etiqueta = (id) => {
  const m = html.match(new RegExp(`<(?:input|select)[^>]*id="${id}"[^>]*>`));
  return m ? m[0] : null;
};

/** Las opciones de un `<select>`: valor y si viene marcada por defecto. */
const opciones = (id) => {
  const bloque = html.match(
    new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`)
  );

  if (!bloque) return null;

  return Array.from(
    bloque[1].matchAll(/<option value="([^"]*)"([^>]*)>/g),
    (m) => ({ valor: m[1], atributos: m[2] })
  );
};

/** La taxonomia del servidor, leida de `Models/types/api.ts`. */
const TIPOS_REPUESTO = (() => {
  const m = apiTypes.match(/TIPOS_REPUESTO\s*=\s*\[([\s\S]*?)\]/);
  return m ? Array.from(m[1].matchAll(/"([^"]+)"/g), (x) => x[1]) : [];
})();

/**
 * El modal de repuestos es `novalidate`: la validacion que corre es
 * `form.checkValidity()`, es decir los atributos del HTML. Si un atributo se
 * pierde en una edicion, el panel vuelve a aceptar cualquier cosa SIN que
 * ningun test se entere. Esto lo vigila.
 */
describe('admin.html: modal de repuestos', () => {
  it('loads the shared rules file before the panel script', () => {
    expect(Reglas).toBeTruthy();
    expect(Reglas.REPUESTO_NOMBRE_REGEX).toBeInstanceOf(RegExp);
    expect(typeof Reglas.REPUESTO_NOMBRE_MENSAJE).toBe('string');
  });

  it('the name input enforces the shared rule, not just "not empty"', () => {
    const tag = etiqueta('repuesto-nombre');

    expect(tag, 'admin.html must keep #repuesto-nombre').not.toBeNull();
    expect(tag).toContain('required');
    expect(tag).toContain('maxlength="120"');
    expect(tag).toContain('minlength="3"');

    // Un `pattern` de HTML esta anclado implicitamente: se comparan sin ^$.
    const patron = Reglas.REPUESTO_NOMBRE_REGEX.source
      .replace(/^\^/, '')
      .replace(/\$$/, '');

    expect(tag).toContain(`pattern="${patron}"`);
  });

  it('the name input rejects the garbage the server rejects', () => {
    const tag = etiqueta('repuesto-nombre');
    const patron = tag.match(/pattern="([^"]*)"/);

    expect(patron, 'the name input must carry a pattern').not.toBeNull();

    // El navegador compila el `pattern` con el flag `v` (no con `u` ni sin
    // flags). Compilarlo distinto es como no probarlo: con `(` sin escapar el
    // patron es invalido en `v` y el navegador lo descarta en silencio.
    const enElNavegador = new RegExp(`^(?:${patron[1]})$`, 'v');

    for (const basura of ['12345', '@@@@', 'ab', '---', '#4']) {
      expect(Reglas.REPUESTO_NOMBRE_REGEX.test(basura), basura).toBe(false);
      expect(enElNavegador.test(basura), basura).toBe(false);
    }

    for (const valido of ['Filtro de aceite', 'Aceite 20W-50 (1 L)', 'Manguera 5/16']) {
      expect(Reglas.REPUESTO_NOMBRE_REGEX.test(valido), valido).toBe(true);
      expect(enElNavegador.test(valido), valido).toBe(true);
    }
  });

  it('requires the stock minimum and both prices', () => {
    for (const id of [
      'repuesto-stock-minimo',
      'repuesto-precio-compra',
      'repuesto-precio-venta',
    ]) {
      const tag = etiqueta(id);

      expect(tag, `admin.html must keep #${id}`).not.toBeNull();
      expect(tag, `#${id} must be required`).toContain('required');
      expect(tag, `#${id} must stay a number input`).toContain('type="number"');
    }
  });

  it('leaves the optional boxes exactly as they were', () => {
    // Pedido explicito del dueño: los recuadros opcionales no se tocan.
    // `cantidad-maxima` es opcional por diseño ("Vacío = sin tope").
    for (const id of [
      'repuesto-marca',
      'repuesto-unidad',
      'repuesto-nro-parte',
      'repuesto-tamano',
      'repuesto-modelo-aplica',
      'repuesto-cantidad-maxima',
    ]) {
      const tag = etiqueta(id);

      expect(tag, `admin.html must keep #${id}`).not.toBeNull();
      expect(tag, `#${id} must stay optional`).not.toContain('required');
    }
  });

  it('the type select offers exactly the server taxonomy', () => {
    const tipos = opciones('repuesto-tipo');

    expect(tipos, 'admin.html must keep #repuesto-tipo').not.toBeNull();
    expect(TIPOS_REPUESTO.length).toBeGreaterThan(0);

    // Sin el marcador vacio, la primera opcion queda elegida y un repuesto
    // nuevo se guarda como "Frenos" aunque nadie lo haya elegido.
    const valores = tipos.filter((o) => o.valor !== '').map((o) => o.valor);

    expect(valores).toEqual([...TIPOS_REPUESTO]);
    expect(tipos[0].valor).toBe('');
    expect(tipos[0].atributos).toContain('disabled');
    expect(tipos[0].atributos).toContain('selected');
    expect(tipos.filter((o) => o.atributos.includes('selected'))).toHaveLength(1);
  });

  it('every pattern in the panel compiles with the browser v flag', () => {
    const patrones = Array.from(html.matchAll(/pattern="([^"]*)"/g), (m) => m[1]);

    expect(patrones.length).toBeGreaterThan(0);

    for (const patron of patrones) {
      expect(
        () => new RegExp(patron, 'v'),
        `this pattern does not compile in the browser: ${patron}`
      ).not.toThrow();
    }
  });
});
