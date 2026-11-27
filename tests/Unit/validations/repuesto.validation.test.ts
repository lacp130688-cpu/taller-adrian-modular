import { describe, expect, it } from "vitest";

import {
  RepuestoInsumoCreateSchema,
  RepuestoInsumoUpdateSchema,
} from "@/inventario/infrastructure/helpers/validations/repuesto.validation";
import { TIPOS_REPUESTO } from "@/types/api";

const TIPO_VALIDO = TIPOS_REPUESTO[0];

/**
 * El minimo para dar de alta un repuesto: nombre, tipo y los tres numeros.
 * El dueño decidio que no se guarda un repuesto sin stock minimo ni precios:
 * un precio de venta vacio terminaba cobrandose a 0.
 */
const BASE = {
  nombre: "Filtro de aceite",
  tipo: TIPO_VALIDO,
  stock_minimo: 5,
  precio_compra: 10,
  precio_venta: 50,
};

describe("RepuestoInsumoCreateSchema", () => {
  it("accepts the minimal payload", () => {
    const result = RepuestoInsumoCreateSchema.safeParse(BASE);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.stock_minimo).toBe(5);
      expect(result.data.precio_compra).toBe(10);
      expect(result.data.precio_venta).toBe(50);
    }
  });

  it("requires the stock minimum and both prices", () => {
    for (const campo of ["stock_minimo", "precio_compra", "precio_venta"]) {
      const payload: Record<string, unknown> = { ...BASE };

      delete payload[campo];

      expect(
        RepuestoInsumoCreateSchema.safeParse(payload).success,
        `${campo} deberia ser obligatorio`
      ).toBe(false);
    }
  });

  it("rejects zero: stock and both prices must be positive", () => {
    for (const campo of ["stock_minimo", "precio_compra", "precio_venta"]) {
      expect(
        RepuestoInsumoCreateSchema.safeParse({ ...BASE, [campo]: 0 }).success,
        `${campo} should not accept zero`
      ).toBe(false);
    }
  });

  it("says 'obligatorio' (not 'debe ser un numero') when the box is empty text", () => {
    const vacio = RepuestoInsumoCreateSchema.safeParse({ ...BASE, precio_venta: "  " });

    expect(vacio.success).toBe(false);
    if (!vacio.success) {
      expect(
        vacio.error.issues.find((issue) => issue.path[0] === "precio_venta")?.message
      ).toBe("El precio de venta es obligatorio");
    }
  });

  it("rejects a type outside the taxonomy", () => {
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, tipo: "NO_EXISTE" }).success).toBe(false);
  });

  it("requires a non-empty name capped at 120 characters", () => {
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, nombre: "" }).success).toBe(false);
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, nombre: "x".repeat(121) }).success).toBe(false);
  });

  it("coerces numeric strings for prices and stock, rejecting negatives", () => {
    const ok = RepuestoInsumoCreateSchema.safeParse({
      ...BASE,
      precio_venta: "120.5",
      stock_minimo: "3",
    });

    expect(ok.success && ok.data.precio_venta).toBe(120.5);
    expect(ok.success && ok.data.stock_minimo).toBe(3);
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, precio_compra: -1 }).success).toBe(false);
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, stock_minimo: 2.5 }).success).toBe(false);
  });

  it("is strict and rejects an unknown key", () => {
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, id: 1 }).success).toBe(false);
  });
});

/**
 * El nombre es lo unico que identifica al item en el catalogo y en una orden.
 * Antes pasaba cualquier cosa (`asdasd`, `12345`, `@@@`, una letra suelta) y
 * despues nadie sabia que era ese repuesto.
 */
describe("RepuestoInsumoCreateSchema (nombre)", () => {
  const parsear = (nombre: string) =>
    RepuestoInsumoCreateSchema.safeParse({ ...BASE, nombre });

  it("accepts how a real repuesto is written", () => {
    for (const nombre of [
      "Filtro de aceite",
      "Aceite 20W-50 (1 L)",
      "Manguera 5/16",
      "Codo 90°",
      "Bujía NGK BKR6E",
      "O'Ring",
      "N.° 4",
      "Kit #4",
      "Filtro A/C",
    ]) {
      expect(parsear(nombre).success, `${nombre} deberia ser valido`).toBe(true);
    }
  });

  it("rejects a name that is only numbers or symbols", () => {
    for (const nombre of ["12345", "---", "@@@@", "#4", "..."]) {
      expect(parsear(nombre).success, `${nombre} deberia ser rechazado`).toBe(false);
    }
  });

  it("rejects a name that does not start with a letter or is too short", () => {
    for (const nombre of ["ab", "a", "2T", "   ", "", " ."]) {
      expect(parsear(nombre).success, `${nombre} deberia ser rechazado`).toBe(false);
    }
  });

  it("trims before judging, so a name pasted with spaces still enters", () => {
    const resultado = parsear("  Filtro de aire  ");

    expect(resultado.success).toBe(true);
    expect(resultado.success && resultado.data.nombre).toBe("Filtro de aire");
  });

  it("explains the rule instead of failing with a generic message", () => {
    const resultado = parsear("12345");

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      const mensaje = resultado.error.issues[0].message;
      expect(mensaje).toContain("empezar con una letra");
      expect(mensaje).toContain("3 caracteres");
    }
  });
});

/**
 * Los techos numericos existen porque las columnas son `NUMERIC(12,2)` /
 * `NUMERIC(12,3)`: un valor mas grande hacia fallar el INSERT en Postgres y el
 * panel recibia un 500 sin saber que campo estaba mal.
 */
describe("RepuestoInsumoCreateSchema (techos numericos)", () => {
  const parsear = (extra: Record<string, unknown>) =>
    RepuestoInsumoCreateSchema.safeParse({ ...BASE, ...extra });

  it("rejects an absurd price instead of breaking the INSERT", () => {
    expect(parsear({ precio_venta: 1e12 }).success).toBe(false);
    expect(parsear({ precio_compra: 100_000_000 }).success).toBe(false);
    expect(parsear({ precio_venta: 99_999 }).success).toBe(true);
  });

  it("rejects an absurd stock or limit", () => {
    expect(parsear({ stock_minimo: 1_000_000 }).success).toBe(false);
    expect(parsear({ cantidad_maxima: 1_000_000 }).success).toBe(false);
    expect(parsear({ stock_minimo: 15 }).success).toBe(true);
  });
});

describe("RepuestoInsumoCreateSchema (cantidad_maxima)", () => {
  it("accepts a number or a numeric string as the limit", () => {
    const numero = RepuestoInsumoCreateSchema.safeParse({ ...BASE, cantidad_maxima: 4 });
    expect(numero.success && numero.data.cantidad_maxima).toBe(4);

    const texto = RepuestoInsumoCreateSchema.safeParse({ ...BASE, cantidad_maxima: "4" });
    expect(texto.success && texto.data.cantidad_maxima).toBe(4);
  });

  it("accepts null, an omitted limit and an empty string as 'sin tope'", () => {
    const nulo = RepuestoInsumoCreateSchema.safeParse({ ...BASE, cantidad_maxima: null });
    expect(nulo.success && nulo.data.cantidad_maxima).toBeNull();

    const ausente = RepuestoInsumoCreateSchema.safeParse(BASE);
    expect(ausente.success && ausente.data.cantidad_maxima).toBeUndefined();

    // El recuadro vacio del formulario: no es "cero unidades", es "sin tope".
    const vacio = RepuestoInsumoCreateSchema.safeParse({ ...BASE, cantidad_maxima: "" });
    expect(vacio.success && vacio.data.cantidad_maxima).toBeUndefined();
  });

  it("rejects zero, negatives and a non-numeric string", () => {
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, cantidad_maxima: 0 }).success).toBe(false);
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, cantidad_maxima: -2 }).success).toBe(false);
    expect(RepuestoInsumoCreateSchema.safeParse({ ...BASE, cantidad_maxima: "muchos" }).success).toBe(false);
  });
});

describe("RepuestoInsumoUpdateSchema", () => {
  it("accepts an empty partial payload", () => {
    expect(RepuestoInsumoUpdateSchema.safeParse({}).success).toBe(true);
    expect(RepuestoInsumoUpdateSchema.safeParse({ precio_venta: 200 }).success).toBe(true);
  });

  it("accepts null to clear the limit and rejects a non-positive one", () => {
    expect(RepuestoInsumoUpdateSchema.safeParse({ cantidad_maxima: null }).success).toBe(true);
    expect(RepuestoInsumoUpdateSchema.safeParse({ cantidad_maxima: 3 }).success).toBe(true);
    expect(RepuestoInsumoUpdateSchema.safeParse({ cantidad_maxima: 0 }).success).toBe(false);
  });
});
