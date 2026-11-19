import { describe, expect, it } from "vitest";
import { hashToken, isValidSessionToken } from "./tokens";

describe("hashToken", () => {
  it("returns a stable 64-character hex digest", () => {
    const hash = hashToken("orbitdesk");

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken("orbitdesk")).toBe(hash);
  });

  it("changes when the token changes", () => {
    expect(hashToken("token-a")).not.toBe(hashToken("token-b"));
  });
});

describe("isValidSessionToken", () => {
  it("accepts a 32-byte hex token", () => {
    expect(isValidSessionToken("a".repeat(64))).toBe(true);
  });

  it("rejects missing, short, uppercase and non-hex values", () => {
    expect(isValidSessionToken(undefined)).toBe(false);
    expect(isValidSessionToken("")).toBe(false);
    expect(isValidSessionToken("a".repeat(63))).toBe(false);
    expect(isValidSessionToken("A".repeat(64))).toBe(false);
    expect(isValidSessionToken(`${"a".repeat(63)}z`)).toBe(false);
  });
});
