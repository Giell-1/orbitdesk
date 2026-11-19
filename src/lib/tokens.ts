import { createHash } from "node:crypto";

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Session cookies contain 32 random bytes rendered as lowercase hex. */
export function isValidSessionToken(
  value: string | undefined
): value is string {
  return !!value && /^[a-f0-9]{64}$/.test(value);
}
