"use server";

import "server-only";

import { z } from "zod";
import { prisma } from "./prisma";
import { requireAdministrator } from "./auth";

const REPORT_RANGES = ["7D", "30D", "90D", "12M"] as const;
type ReportRange = (typeof REPORT_RANGES)[number];

const rangeSchema = z.enum(REPORT_RANGES).default("30D");

const ticketCategoryLabels: Record<string, string> = {
  HARDWARE: "Hardware",
  SOFTWARE: "Software",
  NETWORK: "Network",
  PRINTER: "Printer",
  MICROSOFT_365: "Microsoft 365",
  ACCOUNT_ACCESS: "Account & Access",
  OTHER: "Other",
  UNCATEGORIZED: "Uncategorized",
};

const ticketPriorityLabels: Record<string, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

const maintenanceStatusLabels: Record<string, string> = {
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const maintenanceTypeLabels: Record<string, string> = {
  PREVENTIVE: "Preventive",
  CORRECTIVE: "Corrective",
};

const assetStatusLabels: Record<string, string> = {
  AVAILABLE: "Available",
  ASSIGNED: "Assigned",
  UNDER_MAINTENANCE: "Under Maintenance",
  DEFECTIVE: "Defective",
  RETIRED: "Retired",
  DISPOSED: "Disposed",
};

const helpdeskRoleLabels: Record<string, string> = {
  MANAGER: "Helpdesk Manager",
  TECHNICIAN: "Helpdesk Technician",
};

function getRangeWindow(range: ReportRange) {
  const end = new Date();
  end.setHours(23, 59, 59, 999);

  const start = new Date();
  start.setHours(0, 0, 0, 0);

  if (range === "12M") {
    start.setDate(1);
    start.setMonth(start.getMonth() - 11);

    return {
      start,
      end,
      bucket: "month" as const,
      label: "Last 12 months",
    };
  }

  const days = range === "7D" ? 7 : range === "90D" ? 90 : 30;
  start.setDate(start.getDate() - (days - 1));

  return {
    start,
    end,
    bucket: "day" as const,
    label:
      range === "7D"
        ? "Last 7 days"
        : range === "90D"
          ? "Last 90 days"
          : "Last 30 days",
  };
}

function dateInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

function bucketKey(date: Date, bucket: "day" | "month") {
  const pad = (value: number) => String(value).padStart(2, "0");

  if (bucket === "month") {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
  }

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

function buildVolumeBuckets(
  start: Date,
  end: Date,
  bucket: "day" | "month"
) {
  const buckets: Array<{
    key: string;
    label: string;
    received: number;
    resolved: number;
  }> = [];
  const labelFormat = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
  });
  const monthFormat = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    year: "2-digit",
  });

  if (bucket === "month") {
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);

    while (cursor <= end) {
      buckets.push({
        key: bucketKey(cursor, "month"),
        label: monthFormat.format(cursor),
        received: 0,
        resolved: 0,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    return buckets;
  }

  const cursor = new Date(start);

  while (cursor <= end) {
    buckets.push({
      key: bucketKey(cursor, "day"),
      label: labelFormat.format(cursor),
      received: 0,
      resolved: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return buckets;
}

export async function getReportsDashboardData(input?: unknown) {
  await requireAdministrator();

  const parsed = rangeSchema.safeParse(input ?? "30D");
  const range = parsed.success ? parsed.data : "30D";
  const window = getRangeWindow(range);
  const { start, end, bucket, label } = window;

  const [
    tickets,
    technicianUsers,
    activeTickets,
    urgentTickets,
    assetStatusGroups,
    assetCategories,
    inventoryValue,
    maintenanceStatusGroups,
    maintenanceCompleted,
    maintenanceTypeGroups,
    overdueMaintenance,
    upcomingMaintenance,
    activeEmployees,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        OR: [
          { createdAt: { gte: start, lte: end } },
          { resolvedAt: { gte: start, lte: end } },
        ],
      },
      select: {
        createdAt: true,
        resolvedAt: true,
        status: true,
        priority: true,
        category: true,
        assignedToId: true,
      },
    }),
    prisma.user.findMany({
      where: { accountStatus: "APPROVED", helpdeskRole: { not: null } },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        helpdeskRole: true,
        _count: {
          select: {
            assignedTickets: {
              where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
            },
          },
        },
      },
    }),
    prisma.ticket.count({
      where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
    }),
    prisma.ticket.count({
      where: {
        priority: "URGENT",
        status: { notIn: ["RESOLVED", "CLOSED"] },
      },
    }),
    prisma.asset.groupBy({
      by: ["status"],
      where: { archivedAt: null },
      _count: { _all: true },
    }),
    prisma.assetCategory.findMany({
      where: { assets: { some: { archivedAt: null } } },
      select: {
        name: true,
        _count: { select: { assets: { where: { archivedAt: null } } } },
      },
    }),
    prisma.asset.aggregate({
      where: { archivedAt: null },
      _sum: { purchaseCost: true },
    }),
    prisma.maintenance.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.maintenance.aggregate({
      where: { status: "COMPLETED", completedAt: { gte: start, lte: end } },
      _count: { _all: true },
      _sum: { cost: true },
    }),
    prisma.maintenance.groupBy({
      by: ["type"],
      where: { status: "COMPLETED", completedAt: { gte: start, lte: end } },
      _count: { _all: true },
      _sum: { cost: true },
    }),
    prisma.maintenance.count({
      where: { status: "SCHEDULED", scheduledAt: { lt: new Date() } },
    }),
    prisma.maintenance.count({
      where: {
        status: "SCHEDULED",
        scheduledAt: {
          gte: new Date(),
          lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      },
    }),
    prisma.employee.count({ where: { isActive: true } }),
  ]);

  const volume = buildVolumeBuckets(start, end, bucket);
  const volumeByKey = new Map(volume.map(item => [item.key, item]));

  const ticketStatusCounts = {
    PENDING: 0,
    IN_PROGRESS: 0,
    RESOLVED: 0,
  };
  const categoryCounts = new Map<string, number>();
  const priorityCounts = new Map<string, number>();
  const technicianCounts = new Map<
    string,
    { assigned: number; resolved: number }
  >();

  let ticketsReceived = 0;
  let cohortResolved = 0;
  let resolutionHoursTotal = 0;
  let resolutionHoursCount = 0;
  let resolvedInPeriod = 0;

  for (const ticket of tickets) {
    const createdInRange =
      ticket.createdAt >= start && ticket.createdAt <= end;
    const resolvedInRange =
      ticket.resolvedAt !== null &&
      ticket.resolvedAt >= start &&
      ticket.resolvedAt <= end;

    if (resolvedInRange) {
      resolvedInPeriod += 1;
      const bucketItem = volumeByKey.get(bucketKey(ticket.resolvedAt!, bucket));
      if (bucketItem) bucketItem.resolved += 1;
    }

    if (!createdInRange) continue;

    ticketsReceived += 1;

    const receivedBucket = volumeByKey.get(
      bucketKey(ticket.createdAt, bucket)
    );
    if (receivedBucket) receivedBucket.received += 1;

    if (ticket.status === "OPEN" || ticket.status === "PENDING") {
      ticketStatusCounts.PENDING += 1;
    } else if (
      ticket.status === "ASSIGNED" ||
      ticket.status === "IN_PROGRESS"
    ) {
      ticketStatusCounts.IN_PROGRESS += 1;
    } else {
      ticketStatusCounts.RESOLVED += 1;
      cohortResolved += 1;

      if (ticket.resolvedAt) {
        const hours =
          (ticket.resolvedAt.getTime() - ticket.createdAt.getTime()) /
          3_600_000;
        if (hours >= 0) {
          resolutionHoursTotal += hours;
          resolutionHoursCount += 1;
        }
      }
    }

    const categoryKey = ticket.category ?? "UNCATEGORIZED";
    categoryCounts.set(categoryKey, (categoryCounts.get(categoryKey) ?? 0) + 1);
    priorityCounts.set(
      ticket.priority,
      (priorityCounts.get(ticket.priority) ?? 0) + 1
    );

    if (ticket.assignedToId) {
      const current = technicianCounts.get(ticket.assignedToId) ?? {
        assigned: 0,
        resolved: 0,
      };
      current.assigned += 1;
      if (ticket.status === "RESOLVED" || ticket.status === "CLOSED") {
        current.resolved += 1;
      }
      technicianCounts.set(ticket.assignedToId, current);
    }
  }

  const assetStatusCounts = new Map(
    assetStatusGroups.map(group => [group.status, group._count._all])
  );

  const maintenanceStatusCounts = new Map(
    maintenanceStatusGroups.map(group => [group.status, group._count._all])
  );

  const technicians = technicianUsers
    .map(user => {
      const counts = technicianCounts.get(user.id) ?? {
        assigned: 0,
        resolved: 0,
      };

      return {
        id: user.id,
        fullName: user.fullName,
        role: user.helpdeskRole
          ? helpdeskRoleLabels[user.helpdeskRole] ?? user.helpdeskRole
          : "Helpdesk",
        active: user._count.assignedTickets,
        assigned: counts.assigned,
        resolved: counts.resolved,
      };
    })
    .sort(
      (a, b) =>
        b.active - a.active ||
        b.assigned - a.assigned ||
        a.fullName.localeCompare(b.fullName)
    )
    .slice(0, 8);

  const totalAssets = assetStatusGroups.reduce(
    (total, group) => total + group._count._all,
    0
  );

  return {
    range: {
      key: range,
      label,
      from: dateInputValue(start),
      to: dateInputValue(end),
      bucket,
    },
    generatedAt: new Date().toISOString(),
    overview: {
      ticketsReceived,
      ticketsResolved: resolvedInPeriod,
      cohortResolved,
      resolutionRate:
        ticketsReceived > 0
          ? Math.round((cohortResolved / ticketsReceived) * 1000) / 10
          : null,
      avgResolutionHours:
        resolutionHoursCount > 0
          ? Math.round((resolutionHoursTotal / resolutionHoursCount) * 10) / 10
          : null,
      activeTickets,
      urgentTickets,
      totalAssets,
      assetsUnderMaintenance:
        assetStatusCounts.get("UNDER_MAINTENANCE") ?? 0,
      inventoryValue: inventoryValue._sum.purchaseCost?.toString() ?? "0",
      maintenanceCompleted: maintenanceCompleted._count._all,
      maintenanceSpend: maintenanceCompleted._sum.cost?.toString() ?? "0",
      maintenanceOverdue: overdueMaintenance,
      maintenanceUpcoming: upcomingMaintenance,
      activeEmployees,
    },
    volume,
    ticketStatus: [
      {
        key: "PENDING",
        label: "Pending",
        count: ticketStatusCounts.PENDING,
      },
      {
        key: "IN_PROGRESS",
        label: "In Progress",
        count: ticketStatusCounts.IN_PROGRESS,
      },
      {
        key: "RESOLVED",
        label: "Resolved / Closed",
        count: ticketStatusCounts.RESOLVED,
      },
    ],
    ticketPriority: ["URGENT", "HIGH", "MEDIUM", "LOW"].map(key => ({
      key,
      label: ticketPriorityLabels[key],
      count: priorityCounts.get(key) ?? 0,
    })),
    ticketCategory: [
      ...categoryCounts.entries(),
    ]
      .map(([key, count]) => ({
        key,
        label: ticketCategoryLabels[key] ?? key,
        count,
      }))
      .sort((a, b) => b.count - a.count),
    assetStatus: (
      [
        "ASSIGNED",
        "AVAILABLE",
        "UNDER_MAINTENANCE",
        "DEFECTIVE",
        "RETIRED",
        "DISPOSED",
      ] as const
    ).map(key => ({
      key,
      label: assetStatusLabels[key],
      count: assetStatusCounts.get(key) ?? 0,
    })),
    assetCategories: assetCategories
      .map(category => ({
        name: category.name,
        count: category._count.assets,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7),
    maintenanceStatus: (
      ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const
    ).map(key => ({
      key,
      label: maintenanceStatusLabels[key],
      count: maintenanceStatusCounts.get(key) ?? 0,
    })),
    maintenanceType: (
      ["PREVENTIVE", "CORRECTIVE"] as const
    ).map(key => {
      const group = maintenanceTypeGroups.find(item => item.type === key);

      return {
        key,
        label: maintenanceTypeLabels[key],
        count: group?._count._all ?? 0,
        spend: group?._sum.cost?.toString() ?? "0",
      };
    }),
    technicians,
  };
}
