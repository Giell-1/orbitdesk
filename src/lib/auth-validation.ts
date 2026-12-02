import type { ZodType } from "zod";
import { loginSchema, registrationSchema } from "./auth-schemas";

export type LoginErrors = Partial<Record<"email" | "password", string>>;
export type RegistrationErrors = Partial<
  Record<"fullName" | "email" | "password" | "confirmPassword", string>
>;

export type LoginValues = { email: string; password: string };
export type RegistrationValues = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

function firstIssue(schema: ZodType, value: string) {
  const result = schema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

/* Login ------------------------------------------------------------------- */

export function validateLoginEmail(value: string) {
  if (!value.trim()) return "Enter your email address.";
  return firstIssue(loginSchema.shape.email, value);
}

export function validateLoginPassword(value: string) {
  if (!value) return "Enter your password.";
  return firstIssue(loginSchema.shape.password, value);
}

export function validateLogin(values: LoginValues): LoginErrors {
  return {
    email: validateLoginEmail(values.email),
    password: validateLoginPassword(values.password),
  };
}

/* Registration ------------------------------------------------------------ */

export function validateFullName(value: string) {
  if (!value.trim()) return "Enter your full name.";
  return firstIssue(registrationSchema.shape.fullName, value);
}

export function validateRegistrationEmail(value: string) {
  if (!value.trim()) return "Enter your email address.";
  return firstIssue(registrationSchema.shape.email, value);
}

export function validateRegistrationPassword(value: string) {
  if (!value) return "Create a password.";
  return firstIssue(registrationSchema.shape.password, value);
}

export function validateConfirmPassword(password: string, confirmation: string) {
  if (!confirmation) return "Re-enter your password.";
  const issue = firstIssue(registrationSchema.shape.confirmPassword, confirmation);
  if (issue) return issue;
  if (password !== confirmation) return "Passwords do not match.";
  return undefined;
}

export function validateRegistrationDetails(
  values: Pick<RegistrationValues, "fullName" | "email">,
): RegistrationErrors {
  return {
    fullName: validateFullName(values.fullName),
    email: validateRegistrationEmail(values.email),
  };
}

export function validateRegistrationSecurity(
  values: Pick<RegistrationValues, "password" | "confirmPassword">,
): RegistrationErrors {
  return {
    password: validateRegistrationPassword(values.password),
    confirmPassword: validateConfirmPassword(values.password, values.confirmPassword),
  };
}

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  return {
    ...validateRegistrationDetails(values),
    ...validateRegistrationSecurity(values),
  };
}

/* Password strength ------------------------------------------------------- */

export function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export const passwordStrengthLabels = [
  "Too short",
  "Weak",
  "Fair",
  "Good",
  "Strong",
  "Excellent",
] as const;
