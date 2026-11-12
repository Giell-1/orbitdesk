"use server";

import "server-only";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { requireAdministrator } from "./auth";
import {
  SETTINGS_DEFAULTS as DEFAULTS,
  SETTINGS_KEYS,
  toSettingNumber as toNumber,
} from "./settings-keys";

export type SettingsValues = {
  organizationName: string;
  organizationEmail: string;
  organizationPhone: string;
  organizationAddress: string;
  defaultTheme: "dark" | "light";
  ticketSlaHours: number;
  warrantyAlertDays: number;
  lastUpdatedAt: string | null;
};

const settingsSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  organizationEmail: z
    .string()
    .trim()
    .max(190)
    .refine(value => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a valid email address."),
  organizationPhone: z.string().trim().max(40),
  organizationAddress: z.string().trim().max(500),
  defaultTheme: z.enum(["dark", "light"]),
  ticketSlaHours: z
    .number()
    .int()
    .min(1, "SLA must be at least 1 hour.")
    .max(720, "SLA cannot exceed 720 hours."),
  warrantyAlertDays: z
    .number()
    .int()
    .min(1, "Alert window must be at least 1 day.")
    .max(3650, "Alert window cannot exceed 3650 days."),
});

export async function getSettings(): Promise<SettingsValues> {
  await requireAdministrator();

  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(SETTINGS_KEYS) } },
  });

  const byKey = new Map(rows.map(row => [row.key, row.value]));

  const lastUpdatedAt = rows.reduce<Date | null>(
    (latest, row) => (!latest || row.updatedAt > latest ? row.updatedAt : latest),
    null
  );

  return {
    organizationName:
      byKey.get(SETTINGS_KEYS.organizationName) ?? DEFAULTS.organizationName,
    organizationEmail:
      byKey.get(SETTINGS_KEYS.organizationEmail) ?? DEFAULTS.organizationEmail,
    organizationPhone:
      byKey.get(SETTINGS_KEYS.organizationPhone) ?? DEFAULTS.organizationPhone,
    organizationAddress:
      byKey.get(SETTINGS_KEYS.organizationAddress) ?? DEFAULTS.organizationAddress,
    defaultTheme:
      (byKey.get(SETTINGS_KEYS.defaultTheme) as "dark" | "light" | undefined) ??
      DEFAULTS.defaultTheme,
    ticketSlaHours: toNumber(
      byKey.get(SETTINGS_KEYS.ticketSlaHours),
      DEFAULTS.ticketSlaHours
    ),
    warrantyAlertDays: toNumber(
      byKey.get(SETTINGS_KEYS.warrantyAlertDays),
      DEFAULTS.warrantyAlertDays
    ),
    lastUpdatedAt: lastUpdatedAt ? lastUpdatedAt.toISOString() : null,
  };
}

export async function updateSettingsAction(input: unknown) {
  const administrator = await requireAdministrator();
  const parsed = settingsSchema.safeParse(input);

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      success: false as const,
      message: issue?.message ?? "Please check the settings details.",
      field: issue?.path.join("."),
    };
  }

  const data = parsed.data;

  const entries: Array<[string, string]> = [
    [SETTINGS_KEYS.organizationName, data.organizationName],
    [SETTINGS_KEYS.organizationEmail, data.organizationEmail],
    [SETTINGS_KEYS.organizationPhone, data.organizationPhone],
    [SETTINGS_KEYS.organizationAddress, data.organizationAddress],
    [SETTINGS_KEYS.defaultTheme, data.defaultTheme],
    [SETTINGS_KEYS.ticketSlaHours, String(data.ticketSlaHours)],
    [SETTINGS_KEYS.warrantyAlertDays, String(data.warrantyAlertDays)],
  ];

  try {
    await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.systemSetting.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        })
      )
    );

    await prisma.auditLog.create({
      data: {
        actorId: administrator.id,
        action: "SETTINGS_UPDATED",
        module: "SYSTEM",
        entityType: "SystemSetting",
        description: "Updated organization details and system preferences.",
        metadata: {
          organizationName: data.organizationName,
          defaultTheme: data.defaultTheme,
          ticketSlaHours: data.ticketSlaHours,
          warrantyAlertDays: data.warrantyAlertDays,
        },
      },
    });

    revalidatePath("/");

    return {
      success: true as const,
      message: "Settings saved successfully.",
    };
  } catch (error) {
    console.error("SETTINGS_UPDATE_FAILURE", error);
    return {
      success: false as const,
      message: "The settings could not be saved. Please try again.",
    };
  }
}