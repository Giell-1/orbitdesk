"use server";

import "server-only";

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { getCurrentUser } from "./auth";
import { appBaseUrl, escapeHtml, sendEmail } from "./email";
import { hashToken } from "./tokens";
import { checkRateLimit, requestKey } from "./rate-limit";

const RESET_TOKEN_MINUTES = 60;

const forgotSchema = z.object({
  email: z.string().trim().email().max(190),
});

const resetSchema = z
  .object({
    token: z.string().trim().min(32).max(200),
    password: z.string().min(12).max(72),
    confirmPassword: z.string().min(12).max(72),
  })
  .refine(data => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
  });

const changeSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    password: z.string().min(12).max(72),
    confirmPassword: z.string().min(12).max(72),
  })
  .refine(data => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
  });

export async function requestPasswordResetAction(formData: FormData) {
  const limit = checkRateLimit(
    await requestKey("password-reset-request"),
    5,
    60 * 60 * 1000
  );

  if (!limit.allowed) {
    redirect("/forgot-password?error=rate-limit");
  }

  const parsed = forgotSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    redirect("/forgot-password?error=invalid");
  }

  const email = parsed.data.email.toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      fullName: true,
      accountStatus: true,
    },
  });

  let devResetUrl: string | null = null;

  // Unknown emails receive the same response as known ones.
  if (user && user.accountStatus !== "REJECTED") {
    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(
      Date.now() + RESET_TOKEN_MINUTES * 60 * 1000
    );

    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt },
      }),
      prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: "PASSWORD_RESET_REQUESTED",
          module: "SYSTEM",
          entityType: "User",
          entityId: user.id,
          description: "Password reset requested from the sign-in page.",
        },
      }),
    ]);

    const resetUrl = `${appBaseUrl()}/reset-password?token=${token}`;

    const delivered = await sendEmail({
      to: [email],
      subject: "[OrbitDesk] Reset your password",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
          <p style="margin:0 0 4px;color:#66756d;font-size:11px;letter-spacing:.14em;">ORBITDESK / PASSWORD RESET</p>
          <h1 style="margin:0 0 16px;color:#12211a;font-size:22px;">Reset your password</h1>
          <p style="color:#22342b;font-size:14px;line-height:1.7;">Hi ${escapeHtml(
            user.fullName
          )}, we received a request to reset the password for your OrbitDesk account.</p>
          <p style="margin:22px 0;">
            <a href="${resetUrl}" style="display:inline-block;background:#12211a;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:6px;font-size:13px;">Choose a new password</a>
          </p>
          <p style="color:#66756d;font-size:12px;line-height:1.7;">This link expires in ${RESET_TOKEN_MINUTES} minutes and can be used once. If you did not request a reset, you can ignore this email.</p>
        </div>
      `,
    });

    // Without an email provider the link is surfaced locally so the flow can
    // still be completed in development.
    if (!delivered && process.env.NODE_ENV !== "production") {
      devResetUrl = resetUrl;
      console.info("ORBITDESK_PASSWORD_RESET_URL", resetUrl);
    }
  }

  redirect(
    `/forgot-password?success=1${
      devResetUrl ? `&dev=${encodeURIComponent(devResetUrl)}` : ""
    }`
  );
}

export async function resetPasswordAction(formData: FormData) {
  const limit = checkRateLimit(
    await requestKey("password-reset-submit"),
    10,
    60 * 60 * 1000
  );

  if (!limit.allowed) {
    redirect("/reset-password?error=rate-limit");
  }

  const token = String(formData.get("token") ?? "");

  const parsed = resetSchema.safeParse({
    token,
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    const mismatch = parsed.error.issues.some(
      issue => issue.path[0] === "confirmPassword"
    );
    redirect(
      `/reset-password?error=${mismatch ? "mismatch" : "invalid"}&token=${encodeURIComponent(
        token
      )}`
    );
  }

  const tokenHash = hashToken(parsed.data.token);

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });

  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    redirect("/reset-password?error=expired");
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.deleteMany({
        where: { userId: record.userId },
      }),
      // Existing sessions are revoked so a stolen session cannot survive.
      prisma.authSession.deleteMany({ where: { userId: record.userId } }),
      prisma.auditLog.create({
        data: {
          actorId: record.userId,
          action: "PASSWORD_RESET_COMPLETED",
          module: "SYSTEM",
          entityType: "User",
          entityId: record.userId,
          description: "Password reset completed. Active sessions were revoked.",
        },
      }),
    ]);
  } catch {
    redirect("/reset-password?error=failed");
  }

  redirect("/login?reset=1");
}

export async function changePasswordAction(formData: FormData) {
  const limit = checkRateLimit(
    await requestKey("password-change"),
    10,
    60 * 60 * 1000
  );

  if (!limit.allowed) {
    redirect("/account?error=rate-limit");
  }

  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const parsed = changeSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    const mismatch = parsed.error.issues.some(
      issue => issue.path[0] === "confirmPassword"
    );
    redirect(`/account?error=${mismatch ? "mismatch" : "invalid"}`);
  }

  const record = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });

  if (
    !record ||
    !(await bcrypt.compare(parsed.data.currentPassword, record.passwordHash))
  ) {
    redirect("/account?error=current");
  }

  if (await bcrypt.compare(parsed.data.password, record.passwordHash)) {
    redirect("/account?error=same");
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    }),
    prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: "PASSWORD_CHANGED",
        module: "SYSTEM",
        entityType: "User",
        entityId: user.id,
        description: "Changed their own password.",
      },
    }),
  ]);

  redirect("/account?success=1");
}
