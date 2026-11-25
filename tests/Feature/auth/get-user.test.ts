import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import { getUser, type AuthUser } from "@/lib/auth/get-user";

/**
 * The admin client is injected at the module boundary instead of being cast
 * into a partial `TypedSupabaseAdminClient`: `getUser` only reads
 * `auth.getUser`, and the mock factory is not type-checked against the real
 * Supabase client. Returning `undefined` keeps every existing call site intact.
 */
const { getUserMock } = vi.hoisted(() => ({ getUserMock: vi.fn() }));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({ auth: { getUser: getUserMock } }),
}));

/** Queues the next `getUser` result; no client instance is needed in the test. */
function adminClient(result: unknown): undefined {
  getUserMock.mockResolvedValueOnce(result);
  return undefined;
}

beforeEach(() => {
  getUserMock.mockReset();
});

/** Builds a Supabase-shaped successful `getUser` payload. */
function verifiedUser(overrides: {
  id?: string;
  email?: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
} = {}) {
  return {
    data: {
      user: {
        id: overrides.id ?? "user-uuid",
        email: "email" in overrides ? overrides.email : "user@example.com",
        app_metadata: overrides.app_metadata ?? {},
        user_metadata: overrides.user_metadata ?? {},
      },
    },
    error: null,
  };
}

function requestWith(header?: string): Request {
  return new Request("http://localhost/api/x", {
    headers: header === undefined ? {} : { authorization: header },
  });
}

async function caught(fn: () => Promise<unknown>): Promise<ApiError> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected an ApiError to be thrown");
}

describe("getUser — bearer extraction", () => {
  it("throws 401 when the Authorization header is absent", async () => {
    const error = await caught(() => getUser(requestWith(), adminClient(verifiedUser())));

    expect(error.statusCode).toBe(401);
    expect(error.code).toBe("UNAUTHORIZED");
  });

  it("throws 401 on a blank header, a wrong scheme, or a scheme with no token", async () => {
    for (const header of ["   ", "Basic abc", "Bearer", "Bearer   "]) {
      const error = await caught(() => getUser(requestWith(header), adminClient(verifiedUser())));
      expect(error.statusCode).toBe(401);
    }
  });

  it("matches the Bearer scheme case-insensitively, as RFC 6750 requires", async () => {
    const user = await getUser(requestWith("bearer abc123"), adminClient(verifiedUser()));

    expect(user.userId).toBe("user-uuid");
  });

  it("does not touch the admin client when no token can be extracted", async () => {
    await caught(() => getUser(requestWith("Token x"), adminClient(verifiedUser())));

    expect(getUserMock).not.toHaveBeenCalled();
  });
});

describe("getUser — token verification", () => {
  it("maps a verified user and returns only the minimal principal", async () => {
    const user: AuthUser = await getUser(
      requestWith("Bearer good"),
      adminClient(verifiedUser({ id: "abc", email: "a@b.com", app_metadata: { role: "ADMIN" } }))
    );

    expect(user).toEqual({ userId: "abc", email: "a@b.com", role: "ADMIN" });
  });

  it("forwards the extracted token to Supabase", async () => {
    await getUser(requestWith("Bearer the-token"), adminClient(verifiedUser()));

    expect(getUserMock).toHaveBeenCalledWith("the-token");
  });

  it("throws the same opaque 401 when Supabase rejects the token", async () => {
    const client = adminClient({ data: { user: null }, error: { message: "invalid jwt" } });
    const error = await caught(() => getUser(requestWith("Bearer bad"), client));

    expect(error.statusCode).toBe(401);
    expect(error.code).toBe("UNAUTHORIZED");
  });

  it("throws 401 when the response carries no user and no error", async () => {
    const error = await caught(() => getUser(requestWith("Bearer bad"), adminClient({ data: { user: null }, error: null })));

    expect(error.statusCode).toBe(401);
  });
});

describe("getUser — role resolution", () => {
  it("reads the role from app_metadata and uppercases it", async () => {
    const user = await getUser(
      requestWith("Bearer t"),
      adminClient(verifiedUser({ app_metadata: { role: "cliente" } }))
    );

    expect(user.role).toBe("CLIENTE");
  });

  it("prefers app_metadata over user_metadata (server-written wins)", async () => {
    const user = await getUser(
      requestWith("Bearer t"),
      adminClient(
        verifiedUser({ app_metadata: { role: "CLIENTE" }, user_metadata: { role: "ADMIN" } })
      )
    );

    expect(user.role).toBe("CLIENTE");
  });

  it("falls back to user_metadata when app_metadata has no role", async () => {
    const user = await getUser(
      requestWith("Bearer t"),
      adminClient(verifiedUser({ app_metadata: {}, user_metadata: { role: "ADMIN" } }))
    );

    expect(user.role).toBe("ADMIN");
  });

  it("returns null for a role outside the closed set or a non-string role", async () => {
    const unknown = await getUser(
      requestWith("Bearer t"),
      adminClient(verifiedUser({ app_metadata: { role: "SUPERUSER" } }))
    );
    const nonString = await getUser(
      requestWith("Bearer t"),
      adminClient(verifiedUser({ app_metadata: { role: 42 } }))
    );

    expect(unknown.role).toBeNull();
    expect(nonString.role).toBeNull();
  });

  it("keeps email null when Supabase does not supply one", async () => {
    const user = await getUser(
      requestWith("Bearer t"),
      adminClient(verifiedUser({ email: null }))
    );

    expect(user.email).toBeNull();
  });
});
