import "server-only";

import { prisma } from "./prisma";

export const SETTINGS_KEYS = {
  organizationName: "organization.name",
  organizationEmail: "organization.email",
  organizationPhone: "organization.phone",
  organizationAddress: "organization.address",
  defaultTheme: "preferences.defaultTheme",
  ticketSlaHours: "preferences.ticketSlaHours",
  warrantyAlertDays: "preferences.warrantyAlertDays",
} as const;

export const SETTINGS_DEFAULTS = {
  organizationName: "OrbitDesk ICT",
  organizationEmail: "",
  organizationPhone: "",
  organizationAddress: "",
  defaultTheme: "dark",
  ticketSlaHours: 24,
  warrantyAlertDays: 90,
} as const;

export function toSettingNumber(value: string | undefined, fallback: number) {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function readNumberSetting(key: string, fallback: number) {
  const row = await prisma.systemSetting.findUnique({
    where: { key },
    select: { value: true },
  });

  return toSettingNumber(row?.value, fallback);
}

export async function getTicketSlaHours() {
  return readNumberSetting(
    SETTINGS_KEYS.ticketSlaHours,
    SETTINGS_DEFAULTS.ticketSlaHours
  );
}

export async function getWarrantyAlertDays() {
  return readNumberSetting(
    SETTINGS_KEYS.warrantyAlertDays,
    SETTINGS_DEFAULTS.warrantyAlertDays
  );
}
