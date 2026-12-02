"use server";

import "server-only";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { requireAdministrator } from "./auth";

const updateSchema = z.object({
  userId: z.string().min(1),
  accountStatus: z.enum(["PENDING", "APPROVED", "REJECTED", "SUSPENDED"]),
  assetRole: z.enum([
    "ASSET_MANAGER",
    "ASSIGNED_ASSET_VIEWER",
    "ADMINISTRATOR",
  ]).nullable(),
  helpdeskRole: z.enum(["MANAGER", "TECHNICIAN"]).nullable(),
});

const resetSchema = z.object({
  userId: z.string().min(1),
  newPassword: z.string().min(12).max(72),
  confirmPassword: z.string().min(12).max(72),
});

export async function getManagedUsers() {
  await requireAdministrator();

  const now = new Date();
  const onlineCutoff = new Date(now.getTime() - 90_000);

  const records = await prisma.user.findMany({
    select: {
      id: true,
      fullName: true,
      email: true,
      employeeId: true,
      systemRole: true,
      accountStatus: true,
      assetRole: true,
      helpdeskRole: true,
      createdAt: true,
      lastLoginAt: true,
      sessions: {
        where: { expiresAt: { gt: now } },
        select: { lastUsedAt: true },
      },
    },
    orderBy: [
      { accountStatus: "asc" },
      { createdAt: "desc" },
    ],
  });

  return records.map(({ sessions, ...user }) => ({
    ...user,
    isOnline: sessions.some(
      (session) =>
        session.lastUsedAt !== null &&
        session.lastUsedAt >= onlineCutoff
    ),
  }));
}

export async function updateManagedUser(input: unknown) {
  const administrator = await requireAdministrator();
  const parsed = updateSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Invalid account or permission details." };
  }

  const data = parsed.data;

  const target = await prisma.user.findUnique({
    where: { id: data.userId },
    select: {
      id: true,
      fullName: true,
      systemRole: true,
      accountStatus: true,
      assetRole: true,
      helpdeskRole: true,
      approvedAt: true,
      approvedById: true,
    },
  });

  if (!target) {
    return { success: false, message: "User account not found." };
  }

  if (target.systemRole === "SUPER_ADMIN" || target.id === administrator.id) {
    return { success: false, message: "Protected administrator account." };
  }

  if (
    data.accountStatus !== "REJECTED" &&
    data.accountStatus !== "SUSPENDED" &&
    !data.assetRole &&
    !data.helpdeskRole
  ) {
    return {
      success: false,
      message: "Assign at least one module role before saving this account.",
    };
  }

  if (
    data.accountStatus === "PENDING" &&
    (data.assetRole || data.helpdeskRole)
  ) {
    return {
      success: false,
      message:
        "A pending account cannot have module access. Set the status to Approved before assigning roles.",
    };
  }

  const assetRole =
    data.accountStatus === "REJECTED" ? null : data.assetRole;

  const helpdeskRole =
    data.accountStatus === "REJECTED" ? null : data.helpdeskRole;

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: target.id },
        data: {
          accountStatus: data.accountStatus,
          assetRole,
          helpdeskRole,
          approvedById:
            data.accountStatus === "APPROVED"
              ? target.approvedAt
                ? target.approvedById
                : administrator.id
              : null,
          approvedAt:
            data.accountStatus === "APPROVED"
              ? target.approvedAt ?? new Date()
              : null,
        },
      }),

      prisma.authSession.deleteMany({
        where: { userId: target.id },
      }),

      prisma.auditLog.create({
        data: {
          actorId: administrator.id,
          action: "USER_ACCESS_UPDATED",
          module: "USER_MANAGEMENT",
          entityType: "User",
          entityId: target.id,
          description:
            `Updated access for ${target.fullName}. ` +
            `Status: ${data.accountStatus}; ` +
            `Asset: ${assetRole ?? "none"}; ` +
            `Helpdesk: ${helpdeskRole ?? "none"}.`,
        },
      }),
    ]);

    revalidatePath("/");

    return {
      success: true,
      message: `Account access updated for ${target.fullName}.`,
    };
  } catch {
    return {
      success: false,
      message: "Unable to update the account. Please try again.",
    };
  }
}

export async function resetManagedUserPassword(input: unknown) {
  const administrator = await requireAdministrator();
  const parsed = resetSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: "Password must be at least 12 characters and no more than 72 characters.",
    };
  }

  const { userId, newPassword, confirmPassword } = parsed.data;

  if (Buffer.byteLength(newPassword, "utf8") > 72) {
    return {
      success: false,
      message: "Password exceeds the 72-byte bcrypt limit.",
    };
  }

  if (newPassword !== confirmPassword) {
    return { success: false, message: "The passwords do not match." };
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, fullName: true, systemRole: true },
  });

  if (!target) {
    return { success: false, message: "User account not found." };
  }

  if (target.systemRole === "SUPER_ADMIN" || target.id === administrator.id) {
    return {
      success: false,
      message: "This account is protected. Use the administrator's own password settings.",
    };
  }

  try {
    const passwordHash = await bcrypt.hash(newPassword, 12);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: target.id },
        data: { passwordHash },
      }),

      prisma.authSession.deleteMany({
        where: { userId: target.id },
      }),

      prisma.auditLog.create({
        data: {
          actorId: administrator.id,
          action: "USER_PASSWORD_RESET",
          module: "USER_MANAGEMENT",
          entityType: "User",
          entityId: target.id,
          description: `Administrator reset the password for ${target.fullName}.`,
        },
      }),
    ]);

    revalidatePath("/");

    return {
      success: true,
      message: `Password reset successfully for ${target.fullName}. Their previous sessions have been revoked.`,
    };
  } catch {
    return {
      success: false,
      message: "Password reset failed. Please try again.",
    };
  }
}
