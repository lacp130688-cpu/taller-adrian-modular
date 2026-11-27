/**
 * Role based access control guards.
 *
 * These are assertion functions: after `requireAdmin(user)` returns, TypeScript
 * knows `user` is a non-null {@link AuthUser}, so a route handler does not need
 * a redundant null check afterwards.
 *
 * NOTE: assertion functions must be declared as `function` declarations (not
 * arrow consts) and the asserted identifier must be a plain reference, which is
 * why this file avoids `const requireRole = ...`.
 */
import { ApiError } from "@/lib/errors/api-error";
import type { UserRole } from "@/types/api";

import type { AuthUser } from "./get-user";

/**
 * Asserts that a user is authenticated AND holds one of the allowed roles.
 *
 * 401 and 403 are kept distinct on purpose: 401 means "log in", 403 means "you
 * are logged in but not allowed", and collapsing them breaks every client's
 * ability to react correctly.
 *
 * @throws {ApiError} 401 when there is no user, 403 when the role is missing or
 *                    not in the allowed list.
 */
export function requireRole(user: AuthUser | null, roles: UserRole[]): asserts user is AuthUser {
  if (user === null || user === undefined) {
    throw ApiError.unauthorized();
  }

  if (user.role === null || !roles.includes(user.role)) {
    throw ApiError.forbidden();
  }
}

/**
 * Asserts that the caller is an administrator.
 *
 * @throws {ApiError} 401 when unauthenticated, 403 when not an admin.
 */
export function requireAdmin(user: AuthUser | null): asserts user is AuthUser {
  requireRole(user, ["ADMIN"]);
}

/**
 * Non-throwing admin check, for filtering/branching instead of guarding.
 */
export function isAdmin(user: AuthUser | null | undefined): boolean {
  return user?.role === "ADMIN";
}