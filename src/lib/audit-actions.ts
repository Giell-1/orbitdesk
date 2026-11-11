"use server";

import "server-only";

import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "./prisma";
import { requireAdministrator } from "./auth";

const AUDIT_PAGE_SIZE = 20;

const auditRanges = ["TODAY", "7D", "30D", "90D", "ALL"] as const;

const auditFilterSchema = z.object({
  search: z.string().trim().max(120).default(""),
  module: z.string().trim().max(80).default("ALL"),
  action: z.string().trim().max(120).default("ALL"),
  range: z.enum(auditRanges).default("30D"),
  page: z.number().int().min(1).max(100_000).default(1),
});

const moduleLabels: Record<string, string> = {
  HELPDESK: "Helpdesk",
  ASSET_INVENTORY: "Asset Inventory",
  MAINTENANCE: "Maintenance",
  USER_MANAGEMENT: "User Management",
  EMPLOYEE_DIRECTORY: "Employee Directory",
  AUTH: "Authentication",
  SYSTEM: "System",
};

function humanize(value: string) {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, character => character.toUpperCase());
}

function getRangeStart(range: (typeof auditRanges)[number]) {
  if (range === "ALL") return null;

  const start = new Date();
  start.setHours(0, 0, 0, 0);

  if (range === "TODAY") return start;

  const days = range === "7D" ? 7 : range === "90D" ? 90 : 30;
  start.setDate(start.getDate() - (days - 1));
  return start;
}

export async function getAuditHistory(input: unknown) {
  await requireAdministrator();

  const parsed = auditFilterSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      message: "Invalid audit filters. Adjust the filters and try again.",
    };
  }

  const filters = parsed.data;
  const rangeStart = getRangeStart(filters.range);
  const search = filters.search;

  const baseWhere: Prisma.AuditLogWhereInput = {
    ...(filters.module !== "ALL" ? { module: filters.module } : {}),
    ...(filters.action !== "ALL" ? { action: filters.action } : {}),
    ...(search
      ? {
          OR: [
            { description: { contains: search, mode: "insensitive" } },
            { action: { contains: search, mode: "insensitive" } },
            { module: { contains: search, mode: "insensitive" } },
            { entityType: { contains: search, mode: "insensitive" } },
            { entityId: { contains: search, mode: "insensitive" } },
            {
              actor: {
                is: {
                  OR: [
                    { fullName: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const where: Prisma.AuditLogWhereInput = {
    ...baseWhere,
    ...(rangeStart ? { createdAt: { gte: rangeStart } } : {}),
  };

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const total = await prisma.auditLog.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);

  const [today, actorGroups, moduleGroups, logs, allModules, allActions] =
    await Promise.all([
      prisma.auditLog.count({
        where: { ...baseWhere, createdAt: { gte: todayStart } },
      }),
      prisma.auditLog.groupBy({ by: ["actorId"], where }),
      prisma.auditLog.groupBy({ by: ["module"], where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * AUDIT_PAGE_SIZE,
        take: AUDIT_PAGE_SIZE,
        select: {
          id: true,
          action: true,
          module: true,
          entityType: true,
          entityId: true,
          description: true,
          metadata: true,
          ipAddress: true,
          createdAt: true,
          actor: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.auditLog.groupBy({
        by: ["module"],
        _count: { _all: true },
        orderBy: { module: "asc" },
      }),
      prisma.auditLog.groupBy({
        by: ["action"],
        _count: { _all: true },
        orderBy: { action: "asc" },
        take: 200,
      }),
    ]);

  return {
    success: true as const,
    filters: {
      ...filters,
      page,
    },
    stats: {
      total,
      today,
      actors: actorGroups.length,
      modules: moduleGroups.length,
    },
    pagination: {
      page,
      pageSize: AUDIT_PAGE_SIZE,
      total,
      totalPages,
    },
    modules: allModules.map(group => ({
      value: group.module,
      label: moduleLabels[group.module] ?? humanize(group.module),
      count: group._count._all,
    })),
    actions: allActions.map(group => ({
      value: group.action,
      label: humanize(group.action),
      count: group._count._all,
    })),
    logs: logs.map(log => ({
      id: log.id,
      action: log.action,
      actionLabel: humanize(log.action),
      module: log.module,
      moduleLabel: moduleLabels[log.module] ?? humanize(log.module),
      entityType: log.entityType,
      entityId: log.entityId,
      description: log.description,
      metadata: log.metadata,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt.toISOString(),
      actor: log.actor,
    })),
  };
}
