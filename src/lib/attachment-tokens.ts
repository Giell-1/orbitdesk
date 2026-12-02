import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const TOKEN_TTL_MS = 60 * 60 * 1000;
const fallbackSecret = randomBytes(32).toString("hex");
let warnedAboutFallback = false;

function signingSecret() {
  const configured = process.env.ATTACHMENT_SIGNING_SECRET?.trim();

  if (configured) return configured;

  if (!warnedAboutFallback) {
    warnedAboutFallback = true;
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "ATTACHMENT_SIGNING_SECRET is not set. Public attachment links will stop working when the server restarts."
      );
    }
  }

  return fallbackSecret;
}

function signature(attachmentId: string, expiresAt: number) {
  return createHmac("sha256", signingSecret())
    .update(`${attachmentId}.${expiresAt}`)
    .digest("base64url");
}

/** Creates a time-limited token for a public attachment download. */
export function signAttachmentToken(attachmentId: string) {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  return `${expiresAt}.${signature(attachmentId, expiresAt)}`;
}

/** Validates a public attachment token without leaking comparison timing. */
export function verifyAttachmentToken(attachmentId: string, token: string | null) {
  if (!token) return false;

  const [expiresAtRaw, providedSignature] = token.split(".");
  const expiresAt = Number(expiresAtRaw);

  if (!Number.isSafeInteger(expiresAt) || expiresAt < Date.now()) return false;
  if (!providedSignature) return false;

  const expected = Buffer.from(signature(attachmentId, expiresAt));
  const provided = Buffer.from(providedSignature);

  return (
    expected.length === provided.length && timingSafeEqual(expected, provided)
  );
}
