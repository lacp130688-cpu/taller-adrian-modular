import { describe, expect, it, vi } from "vitest";

import { CrearCuentaCompensada } from "@/auth/application/use-cases/crear-cuenta-compensada";
import type {
  CuentaCreadaPort,
  DatosCuentaPort,
  ErrorRevocacion,
  PrincipalAutenticado,
} from "@/auth/domain/ports/auth";
import type {
  AutenticacionPort,
  GestionCuentasPort,
  RevocacionSesionesPort,
} from "@/auth/domain/ports/auth";
import {
  SupabaseAutenticacionAdapter,
  SupabaseGestionCuentasAdapter,
  SupabaseRevocacionSesionesAdapter,
} from "@/auth/infrastructure/repositories/supabase-auth.adapter";
import { ApiError } from "@/lib/errors/api-error";

const principal: PrincipalAutenticado = {
  userId: "u-1",
  email: "ana@example.com",
  role: "CLIENTE",
};

const cuenta: CuentaCreadaPort = { id: "u-1", id_cliente: 42 };

const datos: DatosCuentaPort = {
  email: "ana@example.com",
  password: "secreto123",
  nombres: "Ana",
  apellidos: "Pérez",
  telefono: "76268556",
  role: "CLIENTE",
};

/** Compile-time contracts: each double must satisfy the port it replaces. */
function crearDobles() {
  return {
    autenticacion: {
      verificar: vi.fn().mockResolvedValue(principal),
    } satisfies AutenticacionPort,
    cuentas: {
      crearCuenta: vi.fn().mockResolvedValue(cuenta),
    } satisfies GestionCuentasPort,
    revocacion: {
      revocar: vi.fn().mockResolvedValue({ error: null }),
    } satisfies RevocacionSesionesPort,
  };
}

describe("auth ports contract", () => {
  it("creates the compensated account through the port without a repository coercion", async () => {
    const doble = crearDobles();

    const resultado = await new CrearCuentaCompensada(doble.cuentas).execute(datos);

    expect(resultado).toEqual(cuenta);
    expect(doble.cuentas.crearCuenta).toHaveBeenCalledWith(datos);
  });

  it("keeps the compensated use case result identical to a direct port call", async () => {
    const doble = crearDobles();
    const adaptador = new SupabaseGestionCuentasAdapter(doble.cuentas) satisfies GestionCuentasPort;
    const esperado = await doble.cuentas.crearCuenta(datos);

    const obtenido = await new CrearCuentaCompensada(adaptador).execute(datos);

    expect(obtenido).toEqual(esperado);
    expect(doble.cuentas.crearCuenta).toHaveBeenCalledWith(datos);
  });

  it("propagates the mapped 409 failure instead of hiding the compensation", async () => {
    const doble = crearDobles();
    doble.cuentas.crearCuenta.mockRejectedValueOnce(
      ApiError.conflict("El correo ya está registrado", [
        "Utilice otro correo o inicie sesión con el existente.",
      ])
    );

    await expect(
      new CrearCuentaCompensada(doble.cuentas).execute({ ...datos, role: "ADMIN" })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "CONFLICT",
      message: "El correo ya está registrado",
    });
  });

  it("delegates token verification and preserves the minimal principal", async () => {
    const doble = crearDobles();
    const adaptador = new SupabaseAutenticacionAdapter(
      doble.autenticacion
    ) satisfies AutenticacionPort;
    const request = new Request("http://localhost/api/auth/me", {
      headers: { authorization: "Bearer t" },
    });

    const obtenido = await adaptador.verificar(request);

    expect(obtenido).toEqual(principal);
    expect(doble.autenticacion.verificar).toHaveBeenCalledWith(request);
  });

  it("propagates the 401 from the authentication port unchanged", async () => {
    const doble = crearDobles();
    doble.autenticacion.verificar.mockRejectedValueOnce(ApiError.unauthorized());
    const adaptador = new SupabaseAutenticacionAdapter(doble.autenticacion);

    await expect(
      adaptador.verificar(new Request("http://localhost/api/auth/me"))
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "UNAUTHORIZED",
      message: "No autenticado",
    });
  });

  it("revokes other sessions with the newly issued access token", async () => {
    const doble = crearDobles();
    const adaptador = new SupabaseRevocacionSesionesAdapter(
      doble.revocacion
    ) satisfies RevocacionSesionesPort;

    const resultado = await adaptador.revocar("nuevo-token", "others");

    expect(resultado).toEqual({ error: null });
    expect(doble.revocacion.revocar).toHaveBeenCalledWith("nuevo-token", "others");
  });

  it("forwards an already-invalid token error without changing its code", async () => {
    const doble = crearDobles();
    const error: ErrorRevocacion = {
      status: 401,
      code: "bad_jwt",
      message: "Invalid JWT",
    };
    doble.revocacion.revocar.mockResolvedValueOnce({ error });
    const adaptador = new SupabaseRevocacionSesionesAdapter(doble.revocacion);

    expect(await adaptador.revocar("viejo-token")).toEqual({ error });
    expect(doble.revocacion.revocar).toHaveBeenCalledWith("viejo-token");
  });
});
