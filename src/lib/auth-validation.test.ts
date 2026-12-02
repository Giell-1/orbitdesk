import { describe, expect, it } from "vitest";
import {
  passwordStrength,
  passwordStrengthLabels,
  validateConfirmPassword,
  validateFullName,
  validateLogin,
  validateLoginEmail,
  validateLoginPassword,
  validateRegistration,
  validateRegistrationDetails,
  validateRegistrationEmail,
  validateRegistrationPassword,
  validateRegistrationSecurity,
} from "./auth-validation";

const strongPassword = "Orbitdesk#2026";

describe("login validation", () => {
  it("requires an email address", () => {
    expect(validateLoginEmail("")).toBe("Enter your email address.");
    expect(validateLoginEmail("   ")).toBe("Enter your email address.");
  });

  it("rejects malformed email addresses", () => {
    expect(validateLoginEmail("not-an-email")).toBe("Enter a valid email address.");
    expect(validateLoginEmail("user@")).toBe("Enter a valid email address.");
  });

  it("accepts and trims a valid email address", () => {
    expect(validateLoginEmail("  user@example.com  ")).toBeUndefined();
  });

  it("requires a password", () => {
    expect(validateLoginPassword("")).toBe("Enter your password.");
    expect(validateLoginPassword("secret")).toBeUndefined();
  });

  it("rejects passwords over 72 characters", () => {
    expect(validateLoginPassword("a".repeat(73))).toBe(
      "Password must be 72 characters or fewer.",
    );
  });

  it("aggregates field errors", () => {
    expect(validateLogin({ email: "", password: "" })).toEqual({
      email: "Enter your email address.",
      password: "Enter your password.",
    });
    expect(validateLogin({ email: "user@example.com", password: "secret" })).toEqual({
      email: undefined,
      password: undefined,
    });
  });
});

describe("registration validation", () => {
  it("requires a full name of at least two characters", () => {
    expect(validateFullName("")).toBe("Enter your full name.");
    expect(validateFullName(" A ")).toBe("Full name must be at least 2 characters.");
    expect(validateFullName("Ada Lovelace")).toBeUndefined();
  });

  it("rejects full names over 100 characters", () => {
    expect(validateFullName("a".repeat(101))).toBe(
      "Full name must be 100 characters or fewer.",
    );
  });

  it("validates the email with the same rules as login", () => {
    expect(validateRegistrationEmail("")).toBe("Enter your email address.");
    expect(validateRegistrationEmail("nope")).toBe("Enter a valid email address.");
    expect(validateRegistrationEmail("ada@orbitdesk.io")).toBeUndefined();
  });

  it("requires a password of at least 12 characters", () => {
    expect(validateRegistrationPassword("")).toBe("Create a password.");
    expect(validateRegistrationPassword("short")).toBe(
      "Password must be at least 12 characters.",
    );
    expect(validateRegistrationPassword(strongPassword)).toBeUndefined();
  });

  it("requires a matching confirmation", () => {
    expect(validateConfirmPassword(strongPassword, "")).toBe("Re-enter your password.");
    expect(validateConfirmPassword(strongPassword, "short")).toBe(
      "Confirm your password (12 characters or more).",
    );
    expect(validateConfirmPassword(strongPassword, "Orbitdesk#2027")).toBe(
      "Passwords do not match.",
    );
    expect(validateConfirmPassword(strongPassword, strongPassword)).toBeUndefined();
  });

  it("validates each step independently", () => {
    expect(
      validateRegistrationDetails({ fullName: "Ada Lovelace", email: "ada@orbitdesk.io" }),
    ).toEqual({ fullName: undefined, email: undefined });

    expect(
      validateRegistrationSecurity({
        password: strongPassword,
        confirmPassword: strongPassword,
      }),
    ).toEqual({ password: undefined, confirmPassword: undefined });

    expect(
      validateRegistrationDetails({ fullName: "", email: "bad" }),
    ).toMatchObject({
      fullName: "Enter your full name.",
      email: "Enter a valid email address.",
    });
  });

  it("validates the complete form", () => {
    expect(
      validateRegistration({
        fullName: "Ada Lovelace",
        email: "ada@orbitdesk.io",
        password: strongPassword,
        confirmPassword: strongPassword,
      }),
    ).toEqual({
      fullName: undefined,
      email: undefined,
      password: undefined,
      confirmPassword: undefined,
    });
  });
});

describe("passwordStrength", () => {
  it("scores length, case, numbers and symbols", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("a".repeat(11))).toBe(1);
    expect(passwordStrength("a".repeat(12))).toBe(2);
    expect(passwordStrength(strongPassword)).toBe(5);
  });

  it("keeps the label scale aligned with the score", () => {
    expect(passwordStrengthLabels).toHaveLength(6);
    expect(passwordStrengthLabels[passwordStrength(strongPassword)]).toBe("Excellent");
  });
});
