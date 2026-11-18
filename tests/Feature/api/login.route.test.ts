import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * One active session per account: a successful login MUST revoke every session
 * that was previously issued for the same user. The admin client does this with
 * `signOut(newAccessToken, "others")`, which keeps the session just created and
 * invalidates the older ones. This test pins that the new token - not a stale
 * one - is the JWT handed to the admin API.
 */
const { signInWithPasswordMock, adminSignOutMock } = vi.hoisted(() => ({
  signInWithPasswordMock: vi.fn(),
  adminSignOutMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAnon: () => ({ auth: { signInWithPassword: signInWithPasswordMock } }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({ auth: { admin: { signOut: adminSignOutMock } } }),
}));

import { NextRequest } from "next/server";

import { POST } from "@/app/api/auth/login/route";

function post(body: unknown) {
  return new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

const sesion = {
  access_token: "nuevo-token",
  refresh_token: "refresh",
  token_type: "bearer",
  expires_at: 9999999999,
  expires_in: 3600,
  user: {
    id: "u1",
    email: "ana@example.com",
    app_metadata: { role: "ADMIN" },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  signInWithPasswordMock.mockResolvedValue({ data: { session: sesion }, error: null });
  adminSignOutMock.mockResolvedValue({ data: null, error: null });
});

describe("POST /api/auth/login", () => {
  it("revokes all other sessions with the newly issued access token", async () => {
    const response = await POST(post({ email: "ana@example.com", password: "secreto123" }));

    expect(response.status).toBe(200);
    expect(adminSignOutMock).toHaveBeenCalledWith("nuevo-token", "others");
  });
});
