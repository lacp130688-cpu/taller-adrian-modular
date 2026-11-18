import { beforeEach, describe, expect, it } from "vitest";

import { FixedWindowRateLimiter, type KvLike } from "@/lib/rate-limit";

/** KV de prueba: un Map con lo que el limiter realmente usa. */
class FakeKv implements KvLike {
  private readonly store = new Map<string, string>();
  readonly putCalls: Array<{ key: string; ttl?: number }> = [];

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    this.store.set(key, value);
    this.putCalls.push({ key, ttl: options?.expirationTtl });
  }
}

/** Reloj controlado: el test decide qué hora es. */
let fakeNow = 0;
const now = () => fakeNow;
const SEGUNDO = 1000;
const MINUTO = 60_000;

beforeEach(() => {
  fakeNow = 0;
});

describe("FixedWindowRateLimiter.check", () => {
  const kv = () => new FakeKv();
  const limite = (store: KvLike) => new FixedWindowRateLimiter(store, now);

  it("permite las primeras solicitudes dentro de la ventana", async () => {
    const store = kv();
    const limiter = limite(store);

    for (let i = 0; i < 3; i++) {
      await expect(limiter.check("clave", 3, 60)).resolves.toEqual({ allowed: true });
    }
  });

  it("niega la solicitud que excede el límite y reporta retry-after", async () => {
    const store = kv();
    const limiter = limite(store);
    const ventana = 60;

    for (let i = 0; i < 3; i++) {
      await limiter.check("clave", 3, ventana);
    }

    fakeNow += 30 * SEGUNDO; // a mitad de ventana
    const decision = await limiter.check("clave", 3, ventana);

    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterSeconds).toBe(30);
  });

  it("reinicia el conteo cuando cambia la ventana", async () => {
    const store = kv();
    const limiter = limite(store);

    await limiter.check("clave", 2, 60);
    await limiter.check("clave", 2, 60);
    await expect(limiter.check("clave", 2, 60)).resolves.toMatchObject({ allowed: false });

    fakeNow = 60 * SEGUNDO; // ventana siguiente
    await expect(limiter.check("clave", 2, 60)).resolves.toEqual({ allowed: true });
  });

  it("aísla clientes distintos (misma ventana, claves distintas)", async () => {
    const store = kv();
    const limiter = limite(store);

    await limiter.check("a", 1, 60);
    await expect(limiter.check("b", 1, 60)).resolves.toEqual({ allowed: true });
  });

  it("trata un valor corrupto en KV como 0 (count no rompe)", async () => {
    const store = kv();
    await store.put("rate-limit:0:clave", "no-un-numero");

    await expect(new FixedWindowRateLimiter(store, now).check("clave", 5, 60)).resolves.toEqual({
      allowed: true,
    });
  });

  it("falla abierto si KV no responde la lectura", async () => {
    const roto: KvLike = {
      async get() {
        throw new Error("KV caído");
      },
      async put() {},
    };

    await expect(new FixedWindowRateLimiter(roto, now).check("clave", 5, 60)).resolves.toEqual({
      allowed: true,
    });
  });

  it("falla abierto si KV no persiste el incremento", async () => {
    const roto: KvLike = {
      async get() {
        return null;
      },
      async put() {
        throw new Error("KV caído");
      },
    };

    await expect(new FixedWindowRateLimiter(roto, now).check("clave", 5, 60)).resolves.toEqual({
      allowed: true,
    });
  });

  it("expira el bucket con la ventana (expirationTtl)", async () => {
    const store = kv();
    const limiter = limite(store);

    await limiter.check("clave", 1, 60);

    expect(store.putCalls[0].key).toBe("rate-limit:0:clave");
    expect(store.putCalls[0].ttl).toBe(61);
  });

  it("con schedulePut escribe en background y no bloquea la respuesta", async () => {
    const store = kv();
    const limiter = limite(store);
    const scheduled: Promise<void>[] = [];
    const scheduler = (p: Promise<void>) => {
      scheduled.push(p);
    };

    const decision = await limiter.check("clave", 5, 60, scheduler);

    expect(decision).toEqual({ allowed: true });
    // La escritura sigue ocurriendo (el contador se persiste), solo que
    // diferida: resolver la promesa después no cambia la decisión.
    expect(store.putCalls.length).toBe(1);
    expect(scheduled.length).toBe(1);
    await scheduled[0];
  });

  it("ignora un fallo de la escritura en background (fail-open)", async () => {
    const roto: KvLike = {
      async get() {
        return null;
      },
      async put() {
        throw new Error("KV caído");
      },
    };
    const scheduled: Promise<void>[] = [];
    const scheduler = (p: Promise<void>) => {
      scheduled.push(p);
    };

    const decision = await new FixedWindowRateLimiter(roto, now).check(
      "clave",
      5,
      60,
      scheduler
    );

    expect(decision).toEqual({ allowed: true });
    // El catch interno resuelve la promesa: nada de unhandled rejection.
    await expect(scheduled[0]).resolves.toBeUndefined();
  });
});