"use server";

import "server-only";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "./prisma";
import { requireHelpdeskAccess } from "./auth";
import { generateTicketNumber } from "./ticket-number";
import { TICKET_BRANCHES } from "./ticket-constants";
import { sendNewTicketNotifications } from "./ticket-email";
import { notifyHelpdeskTeam, notifyUser } from "./notifications";
import {
  collectAttachmentFiles,
  saveTicketAttachments,
  validateAttachments,
} from "./ticket-attachments";
import { getTicketSlaHours } from "./settings-keys";
import { slaCutoff } from "./ticket-sla";
import { csvCell } from "./csv-safety";
import { nextResolutionTimestamps } from "./ticket-status";

const TICKET_CATEGORIES = [
  "HARDWARE",
  "SOFTWARE",
  "NETWORK",
  "PRINTER",
  "MICROSOFT_365",
  "ACCOUNT_ACCESS",
  "OTHER",
] as const;

const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

const TICKET_STATUSES = [
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "PENDING",
  "RESOLVED",
  "CLOSED",
] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform(value => (value ? value : null));

const createSchema = z.object({
  requesterName: z.string().trim().min(2).max(120),
  requesterEmail: z.string().trim().email().max(190),
  requesterPhone: z.string().trim().min(5).max(40),
  departmentId: z.string().trim().min(1).max(191),
  branch: z.enum(TICKET_BRANCHES),
  anydeskAddress: optionalText(120),
  description: z.string().trim().min(5).max(4000),
});

const updateSchema = z.object({
  ticketId: z.string().min(1),
  status: z.enum(TICKET_STATUSES),
  priority: z.enum(TICKET_PRIORITIES),
  category: z.enum(TICKET_CATEGORIES).nullable(),
  assignedToId: z.string().min(1).nullable(),
});

const commentSchema = z.object({
  ticketId: z.string().min(1),
  body: z.string().trim().min(1).max(4000),
  isInternal: z.boolean(),
});

const reportSchema = z.object({
  scope: z.enum(["ALL", "ACTIVE", "RESOLVED"]).default("ALL"),
  priority: z.enum(["ALL", "LOW", "MEDIUM", "HIGH", "URGENT"]).default("ALL"),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
});


const reportStatusLabels: Record<string, string> = {
  OPEN: "Pending",
  ASSIGNED: "In Progress",
  IN_PROGRESS: "In Progress",
  PENDING: "Pending",
  RESOLVED: "Resolved / Closed",
  CLOSED: "Resolved / Closed",
};

const reportCategoryLabels: Record<string, string> = {
  HARDWARE: "Hardware",
  SOFTWARE: "Software",
  NETWORK: "Network",
  PRINTER: "Printer",
  MICROSOFT_365: "Microsoft 365",
  ACCOUNT_ACCESS: "Account & Access",
  OTHER: "Other",
};

const reportPriorityLabels: Record<string, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

function parseDateOnly(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function csvTimestamp(value: Date | null | undefined) {
  return value ? value.toISOString() : "";
}

export async function getTicketWorkspaceData() {
  await requireHelpdeskAccess();
  const slaHours = await getTicketSlaHours();

  const [tickets, technicians, departments, total, grouped, overdue, urgent] =
    await Promise.all([
    prisma.ticket.findMany({
      orderBy: { createdAt: "desc" },
      take: 250,
      select: {
        id: true,
        ticketNumber: true,
        requesterName: true,
        requesterEmployeeId: true,
        requesterEmail: true,
        requesterPhone: true,
        branch: true,
        anydeskAddress: true,
        title: true,
        description: true,
        category: true,
        priority: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        resolvedAt: true,
        closedAt: true,
        assignedTo: {
          select: { id: true, fullName: true, helpdeskRole: true },
        },
        department: { select: { id: true, name: true } },
        comments: {
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { createdAt: true },
        },
        _count: { select: { comments: true, attachments: true } },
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
            assignedTickets: { where: { status: { notIn: ["RESOLVED", "CLOSED"] } } },
          },
        },
      },
    }),
    prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.ticket.count(),
    prisma.ticket.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.ticket.count({
      where: {
        status: { notIn: ["RESOLVED", "CLOSED"] },
        createdAt: { lt: slaCutoff(slaHours) },
      },
    }),
    prisma.ticket.count({
      where: {
        priority: "URGENT",
        status: { notIn: ["RESOLVED", "CLOSED"] },
      },
    }),
  ]);

  const byStatus = {
    OPEN: 0,
    ASSIGNED: 0,
    IN_PROGRESS: 0,
    PENDING: 0,
    RESOLVED: 0,
    CLOSED: 0,
  } as Record<(typeof TICKET_STATUSES)[number], number>;

  for (const group of grouped) {
    byStatus[group.status] = group._count._all;
  }

  return {
    tickets,
    technicians,
    departments,
    slaHours,
    stats: {
      total,
      loaded: tickets.length,
      overdue,
      ...byStatus,
      active:
        byStatus.OPEN +
        byStatus.ASSIGNED +
        byStatus.IN_PROGRESS +
        byStatus.PENDING,
      urgent,
    },
  };
}

export async function getTicketSummary() {
  await requireHelpdeskAccess();
  const slaHours = await getTicketSlaHours();

  const [grouped, total, urgent, overdue, recent, responseAggregate] = await Promise.all([
    prisma.ticket.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.ticket.count(),
    prisma.ticket.count({
      where: {
        priority: "URGENT",
        status: { notIn: ["RESOLVED", "CLOSED"] },
      },
    }),
    prisma.ticket.count({
      where: {
        status: { notIn: ["RESOLVED", "CLOSED"] },
        createdAt: { lt: slaCutoff(slaHours) },
      },
    }),
    prisma.ticket.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        ticketNumber: true,
        title: true,
        description: true,
        requesterName: true,
        branch: true,
        category: true,
        priority: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.$queryRaw<
      Array<{
        avg_response_hours: number | null;
        resolved_count: number;
        within_sla: number;
      }>
    >`
      SELECT
        ROUND(
          (AVG(EXTRACT(EPOCH FROM (c.first_comment - t."createdAt"))) / 3600)::numeric,
          1
        )::float8 AS avg_response_hours,
        COUNT(*) FILTER (WHERE t."resolvedAt" IS NOT NULL)::int AS resolved_count,
        COUNT(*) FILTER (
          WHERE t."resolvedAt" IS NOT NULL
            AND EXTRACT(EPOCH FROM (t."resolvedAt" - t."createdAt")) <= ${slaHours * 3600}
        )::int AS within_sla
      FROM "Ticket" t
      LEFT JOIN LATERAL (
        SELECT MIN(tc."createdAt") AS first_comment
        FROM "TicketComment" tc
        WHERE tc."ticketId" = t.id
      ) c ON true
    `,
  ]);

  const responseStats = responseAggregate[0];
  const resolvedCount = responseStats?.resolved_count ?? 0;
  const resolvedWithinSla = responseStats?.within_sla ?? 0;
  const avgResponseHours = responseStats?.avg_response_hours ?? null;
  const slaMetPercent =
    resolvedCount > 0
      ? Math.round((resolvedWithinSla / resolvedCount) * 100)
      : null;

  const byStatus = {
    OPEN: 0,
    ASSIGNED: 0,
    IN_PROGRESS: 0,
    PENDING: 0,
    RESOLVED: 0,
    CLOSED: 0,
  } as Record<(typeof TICKET_STATUSES)[number], number>;

  for (const group of grouped) {
    byStatus[group.status] = group._count._all;
  }

  return {
    total,
    urgent,
    overdue,
    slaHours,
    avgResponseHours,
    slaMetPercent,
    byStatus,
    active:
      byStatus.OPEN +
      byStatus.ASSIGNED +
      byStatus.IN_PROGRESS +
      byStatus.PENDING,
    recent,
  };
}

export async function getTicketDetail(ticketId: string) {
  await requireHelpdeskAccess();

  return prisma.ticket.findUnique({
    where: { id: ticketId },
    select: {
      id: true,
      ticketNumber: true,
      requesterName: true,
      requesterEmployeeId: true,
      requesterEmail: true,
      requesterPhone: true,
      branch: true,
      anydeskAddress: true,
      title: true,
      description: true,
      category: true,
      priority: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      resolvedAt: true,
      closedAt: true,
      assignedTo: {
        select: { id: true, fullName: true, helpdeskRole: true },
      },
      department: { select: { id: true, name: true } },
      comments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          authorId: true,
          authorName: true,
          body: true,
          isInternal: true,
          createdAt: true,
        },
      },
      attachments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
          uploadedBy: { select: { fullName: true } },
        },
      },
    },
  });
}

export async function createTicket(input: unknown) {
  const user = await requireHelpdeskAccess();

  const parsed = createSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      message:
        "Please check the ticket details. Requester, email, phone, department, branch and description are required.",
    };
  }

  const data = parsed.data;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const ticketNumber = await generateTicketNumber();

    try {
      const ticket = await prisma.$transaction(async tx => {
        const created = await tx.ticket.create({
          data: {
            ticketNumber,
            requesterName: data.requesterName,
            requesterEmail: data.requesterEmail,
            requesterPhone: data.requesterPhone,
            departmentId: data.departmentId,
            branch: data.branch,
            anydeskAddress: data.anydeskAddress,
            title: null,
            description: data.description,
            category: null,
            priority: "MEDIUM",
            status: "PENDING",
          },
          select: {
            id: true,
            ticketNumber: true,
            createdAt: true,
            requesterName: true,
            priority: true,
            category: true,
            department: { select: { name: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: "TICKET_CREATED",
            module: "HELPDESK",
            entityType: "TICKET",
            entityId: created.id,
            description: `Created ticket ${created.ticketNumber} for ${created.requesterName}.`,
            metadata: {
              ticketNumber: created.ticketNumber,
              priority: created.priority,
              category: created.category,
            },
          },
        });

        return created;
      });

      revalidatePath("/tickets");
      revalidatePath("/");

      await notifyHelpdeskTeam(
        {
          title: `New ticket ${ticket.ticketNumber}`,
          message: `${data.requesterName} · ${data.branch}`,
          href: "/tickets",
        },
        { excludeUserIds: [user.id] }
      );

      await sendNewTicketNotifications({
        ticketNumber: ticket.ticketNumber,
        requesterName: data.requesterName,
        requesterEmail: data.requesterEmail,
        description: data.description,
        branch: data.branch,
        departmentName: ticket.department?.name ?? null,
        submittedAt: ticket.createdAt,
      }).catch(() => undefined);

      return {
        success: true as const,
        message: `Ticket ${ticket.ticketNumber} created.`,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
      };
    } catch (error) {
      const code = (error as { code?: string }).code;

      if (code === "P2002" && attempt < 4) {
        continue;
      }

      return {
        success: false as const,
        message:
          code === "P2002"
            ? "A ticket number collision occurred. Please try again."
            : "The ticket could not be created. Please try again.",
      };
    }
  }

  return {
    success: false as const,
    message: "The ticket could not be created. Please try again.",
  };
}

export async function updateTicket(input: unknown) {
  const user = await requireHelpdeskAccess();

  const parsed = updateSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      message: "Invalid ticket update. Check the status, priority and assignee.",
    };
  }

  const data = parsed.data;

  const existing = await prisma.ticket.findUnique({
    where: { id: data.ticketId },
    select: {
      id: true,
      ticketNumber: true,
      status: true,
      priority: true,
      category: true,
      assignedToId: true,
      resolvedAt: true,
      closedAt: true,
      slaAlertedAt: true,
    },
  });

  if (!existing) {
    return {
      success: false as const,
      message: "That ticket no longer exists. Refresh the helpdesk.",
    };
  }

  if (data.assignedToId) {
    const assignee = await prisma.user.findUnique({
      where: { id: data.assignedToId },
      select: { helpdeskRole: true, accountStatus: true },
    });

    if (
      !assignee ||
      !assignee.helpdeskRole ||
      assignee.accountStatus !== "APPROVED"
    ) {
      return {
        success: false as const,
        message: "The selected assignee is not an active helpdesk user.",
      };
    }
  }

  const status = data.status;
  const now = new Date();
  const { resolvedAt, closedAt } = nextResolutionTimestamps({
    status,
    previousStatus: existing.status,
    previousResolvedAt: existing.resolvedAt,
    now,
  });
  const reopened =
    (existing.status === "RESOLVED" || existing.status === "CLOSED") &&
    status !== "RESOLVED" &&
    status !== "CLOSED";

  try {
    await prisma.$transaction([
      prisma.ticket.update({
        where: { id: existing.id },
        data: {
          status,
          priority: data.priority,
          category: data.category,
          assignedToId: data.assignedToId,
          resolvedAt,
          closedAt,
          // A reopened ticket may breach the SLA again, so allow a new alert.
          slaAlertedAt: reopened ? null : existing.slaAlertedAt,
        },
      }),

      prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: "TICKET_UPDATED",
          module: "HELPDESK",
          entityType: "TICKET",
          entityId: existing.id,
          description: `Updated ticket ${existing.ticketNumber} to ${status} (${data.priority}).`,
          metadata: {
            previousStatus: existing.status,
            status,
            previousPriority: existing.priority,
            priority: data.priority,
            previousCategory: existing.category,
            category: data.category,
            previousAssigneeId: existing.assignedToId,
            assignedToId: data.assignedToId,
          },
        },
      }),
    ]);
  } catch {
    return {
      success: false as const,
      message: "The ticket update could not be saved. Please try again.",
    };
  }

  revalidatePath("/tickets");
  revalidatePath("/");

  if (data.assignedToId && data.assignedToId !== existing.assignedToId) {
    await notifyUser(data.assignedToId, {
      title: `Ticket ${existing.ticketNumber} assigned to you`,
      message:
        status === "RESOLVED" || status === "CLOSED"
          ? "This ticket was assigned to you as resolved."
          : `Priority ${data.priority} · opened by the helpdesk.`,
      href: "/tickets",
    });
  }

  if (
    resolvedAt &&
    data.assignedToId &&
    data.assignedToId !== user.id &&
    data.assignedToId === existing.assignedToId
  ) {
    await notifyUser(data.assignedToId, {
      title: `Ticket ${existing.ticketNumber} ${status.toLowerCase()}`,
      message: `${user.fullName} marked the ticket ${status.toLowerCase()}.`,
      href: "/tickets",
    });
  }

  return {
    success: true as const,
    message:
      status === "RESOLVED" && resolvedAt
        ? `Ticket ${existing.ticketNumber} resolved at ${resolvedAt.toLocaleString()}.`
        : `Ticket ${existing.ticketNumber} updated.`,
  };
}

export async function generateTicketReport(input: unknown) {
  const user = await requireHelpdeskAccess();

  const parsed = reportSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      message: "Invalid report filters. Check the scope, priority and dates.",
    };
  }

  const data = parsed.data;
  const where: Prisma.TicketWhereInput = {};

  if (data.scope === "ACTIVE") {
    where.status = { notIn: ["RESOLVED", "CLOSED"] };
  } else if (data.scope === "RESOLVED") {
    where.status = { in: ["RESOLVED", "CLOSED"] };
  }

  if (data.priority !== "ALL") {
    where.priority = data.priority;
  }

  const from = parseDateOnly(data.from);
  const to = parseDateOnly(data.to);

  if (from || to) {
    const createdAt: Prisma.DateTimeFilter = {};

    if (from) createdAt.gte = from;

    if (to) {
      const end = new Date(to);
      end.setDate(end.getDate() + 1);
      createdAt.lt = end;
    }

    where.createdAt = createdAt;
  }

  let tickets;

  try {
    tickets = await prisma.ticket.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        ticketNumber: true,
        title: true,
        description: true,
        requesterName: true,
        requesterEmployeeId: true,
        requesterEmail: true,
        requesterPhone: true,
        branch: true,
        anydeskAddress: true,
        category: true,
        priority: true,
        status: true,
        createdAt: true,
        resolvedAt: true,
        closedAt: true,
        updatedAt: true,
        assignedTo: { select: { fullName: true } },
        department: { select: { name: true } },
        _count: { select: { comments: true } },
      },
    });
  } catch {
    return {
      success: false as const,
      message: "The report could not be generated. Please try again.",
    };
  }

  const header = [
    "Ticket Number",
    "Description",
    "Requester",
    "Employee ID",
    "Email",
    "Phone",
    "Department",
    "Branch",
    "AnyDesk Address",
    "Category",
    "Priority",
    "Status",
    "Assigned Technician",
    "Comments",
    "Created At",
    "Resolved At",
    "Closed At",
    "Last Updated",
  ];

  const rows = tickets.map(ticket =>
    [
      ticket.ticketNumber,
      ticket.description,
      ticket.requesterName,
      ticket.requesterEmployeeId ?? "",
      ticket.requesterEmail ?? "",
      ticket.requesterPhone ?? "",
      ticket.department?.name ?? "",
      ticket.branch ?? "",
      ticket.anydeskAddress ?? "",
      reportCategoryLabels[ticket.category ?? ""] ?? ticket.category ?? "Uncategorized",
      reportPriorityLabels[ticket.priority] ?? ticket.priority,
      reportStatusLabels[ticket.status] ?? ticket.status,
      ticket.assignedTo?.fullName ?? "Unassigned",
      ticket._count.comments,
      csvTimestamp(ticket.createdAt),
      csvTimestamp(ticket.resolvedAt),
      csvTimestamp(ticket.closedAt),
      csvTimestamp(ticket.updatedAt),
    ]
      .map(csvCell)
      .join(",")
  );

  const csv = [header.map(csvCell).join(","), ...rows].join("\r\n");

  try {
    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: "TICKET_REPORT_GENERATED",
        module: "HELPDESK",
        entityType: "TICKET",
        description: `Generated a ticket report (${tickets.length} tickets).`,
        metadata: {
          scope: data.scope,
          priority: data.priority,
          from: data.from ?? null,
          to: data.to ?? null,
          count: tickets.length,
        },
      },
    });
  } catch {
    return {
      success: false as const,
      message: "The report could not be recorded. Please try again.",
    };
  }

  return {
    success: true as const,
    csv,
    count: tickets.length,
    filename: `orbitdesk-tickets-${new Date().toISOString().slice(0, 10)}.csv`,
  };
}

export async function addTicketComment(formData: FormData) {
  const user = await requireHelpdeskAccess();

  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };

  const parsed = commentSchema.safeParse({
    ticketId: text("ticketId"),
    body: text("body"),
    isInternal: text("isInternal") === "true",
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message: "Enter a comment before posting.",
    };
  }

  const data = parsed.data;

  const attachmentCheck = validateAttachments(
    collectAttachmentFiles(formData)
  );

  if (!attachmentCheck.ok) {
    return {
      success: false as const,
      message: attachmentCheck.message,
    };
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: data.ticketId },
    select: { id: true, ticketNumber: true, assignedToId: true },
  });

  if (!ticket) {
    return {
      success: false as const,
      message: "That ticket no longer exists. Refresh the helpdesk.",
    };
  }

  try {
    await prisma.$transaction([
      prisma.ticketComment.create({
        data: {
          ticketId: ticket.id,
          authorId: user.id,
          authorName: user.fullName,
          body: data.body,
          isInternal: data.isInternal,
        },
      }),

      prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: "TICKET_COMMENT_ADDED",
          module: "HELPDESK",
          entityType: "TICKET",
          entityId: ticket.id,
          description: `Comment added to ticket ${ticket.ticketNumber}.`,
          metadata: { isInternal: data.isInternal },
        },
      }),
    ]);
  } catch {
    return {
      success: false as const,
      message: "The comment could not be saved. Please try again.",
    };
  }

  const attachments = await saveTicketAttachments({
    ticketId: ticket.id,
    files: attachmentCheck.files,
    uploadedById: user.id,
  });

  if (ticket.assignedToId && ticket.assignedToId !== user.id) {
    await notifyUser(ticket.assignedToId, {
      title: `New update on ${ticket.ticketNumber}`,
      message: `${user.fullName} added ${
        data.isInternal ? "an internal note" : "a public reply"
      }${attachments.saved ? " with attachments" : ""}.`,
      href: "/tickets",
    });
  }

  revalidatePath("/tickets");

  return {
    success: true as const,
    message: attachments.saved
      ? `Comment added with ${attachments.saved} attachment${
          attachments.saved === 1 ? "" : "s"
        }.`
      : "Comment added.",
  };
}
