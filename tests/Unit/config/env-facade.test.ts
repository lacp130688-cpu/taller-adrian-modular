import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  adminBootstrapToken,
  corsAllowedOrigin,
  frontendUrl,
  serviceRoleKey,
  supabaseUrl,
  utcOffsetMinutos,
} from "@/config/env";

const VARIABLES = [
  "ADMIN_BOOTSTRAP_TOKEN",
  "CORS_ALLOWED_ORIGIN",
  "FRONTEND_URL",
  "NEXT_PUBLIC_FRONTEND_URL",
  "PUBLIC_FRONTEND_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "TALLER_UTC_OFFSET_MINUTOS",
] as const;

const original = new Map<string, string | undefined>();

beforeEach(() => {
  original.clear();
  for (const name of VARIABLES) {
    original.set(name, process.env[name]);
    delete process.env[name];
  }
});

afterEach(() => {
  original.forEach((value, name) => {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  });
});

describe("env facade", () => {
  it("reads the existing variables verbatim, without renaming or transforming them", () => {
    process.env.ADMIN_BOOTSTRAP_TOKEN = "token-de-prueba";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-de-prueba";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
    process.env.TALLER_UTC_OFFSET_MINUTOS = "-180";

    expect(adminBootstrapToken()).toBe(process.env.ADMIN_BOOTSTRAP_TOKEN);
    expect(serviceRoleKey()).toBe(process.env.SUPABASE_SERVICE_ROLE_KEY);
    expect(supabaseUrl()).toBe(process.env.NEXT_PUBLIC_SUPABASE_URL);
    expect(utcOffsetMinutos()).toBe(process.env.TALLER_UTC_OFFSET_MINUTOS);
  });

  it("preserves the three-step frontend fallback, including the empty-string fallthrough", () => {
    expect(frontendUrl()).toBeUndefined();

    process.env.PUBLIC_FRONTEND_URL = "https://publico.example";
    expect(frontendUrl()).toBe("https://publico.example");

    process.env.NEXT_PUBLIC_FRONTEND_URL = "https://siguiente.example";
    expect(frontendUrl()).toBe("https://siguiente.example");

    process.env.FRONTEND_URL = "https://principal.example";
    expect(frontendUrl()).toBe("https://principal.example");

    process.env.FRONTEND_URL = "";
    expect(frontendUrl()).toBe("https://siguiente.example");
  });

  it("trims the CORS origin and keeps the wildcard default", () => {
    expect(corsAllowedOrigin()).toBe("*");

    process.env.CORS_ALLOWED_ORIGIN = "  https://taller.example  ";
    expect(corsAllowedOrigin()).toBe("https://taller.example");

    process.env.CORS_ALLOWED_ORIGIN = "   ";
    expect(corsAllowedOrigin()).toBe("*");
  });
});
