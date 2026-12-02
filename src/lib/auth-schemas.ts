import { z } from "zod";

/**
 * Shared by the server actions and the client forms so both validate against
 * exactly the same rules. Constraints must stay in sync with the database
 * columns and the server-side flows.
 */
export const registrationSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be 100 characters or fewer."),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(190, "Email must be 190 characters or fewer."),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters.")
    .max(72, "Password must be 72 characters or fewer."),
  confirmPassword: z
    .string()
    .min(12, "Confirm your password (12 characters or more).")
    .max(72, "Password must be 72 characters or fewer."),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(190, "Email must be 190 characters or fewer."),
  password: z
    .string()
    .min(1, "Enter your password.")
    .max(72, "Password must be 72 characters or fewer."),
});
