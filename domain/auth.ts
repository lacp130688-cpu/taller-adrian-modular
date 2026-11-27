/**
 * Authentication contracts shared by every layer of the backend.
 *
 * The principal is reduced to `{ userId, email, role }` so no token or
 * sensitive claim ever leaves the infrastructure boundary.
 */
import type { UserRole } from "@/types/api";

/** The authenticated principal, as consumed by the rest of the API. */
export interface AuthUser {
  /** Supabase auth user UUID. */
  userId: string;
  email: string | null;
  /** `null` when the account exists but carries no recognised role. */
  role: UserRole | null;
}
