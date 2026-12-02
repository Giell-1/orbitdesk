"use server";

import "server-only";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { generateTicketNumber } from "./ticket-number";
import { TICKET_BRANCHES } from "./ticket-constants";
import { sendNewTicketNotifications } from "./ticket-email";
import { notifyHelpdeskTeam } from "./notifications";
import {
  collectAttachmentFiles,
  saveTicketAttachments,
  validateAttachments,
} from "./ticket-attachments";
import { checkRateLimit, requestKey } from "./rate-limit";
import { signAttachmentToken } from "./attachment-tokens";

const requiredText = (min: number, max: number) =>
  z.string().trim().min(min).max(max);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform(value => (value ? value : null));

const publicTicketSchema = z.object({
  requesterName: requiredText(2, 120),
  requesterEmail: z.string().trim().email().max(190),
  requesterPhone: requiredText(5, 40),
  departmentId: requiredText(1, 191),
  branch: z.enum(TICKET_BRANCHES),
  anydeskAddress: optionalText(120),
  description: requiredText(5, 4000),
});

const trackingSchema = z.object({
  ticketNumber: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .transform(value => value.toUpperCase()),
  email: z.string().trim().email().max(190),
});

export async function getPublicTicketOptions() {
  const departments = await prisma.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return { departments, branches: TICKET_BRANCHES };
}

export async function trackPublicTicket(input: unknown) {
  const limit = checkRateLimit(
    await requestKey("public-ticket-track"),
    30,
    10 * 60 * 1000
  );

  if (!limit.allowed) {
    return {
      success: false as const,
      message: "Too many lookups. Wait a few minutes and try again.",
    };
  }

  const parsed = trackingSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      message: "Enter the ticket reference number and the email used on the request.",
    };
  }

  const ticket = await prisma.ticket.findFirst({
    where: {
      ticketNumber: parsed.data.ticketNumber,
      requesterEmail: { equals: parsed.data.email, mode: "insensitive" },
    },
    select: {
      ticketNumber: true,
      status: true,
      branch: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      resolvedAt: true,
      department: { select: { name: true } },
      assignedTo: { select: { fullName: true } },
      comments: {
        where: { isInternal: false },
        orderBy: { createdAt: "asc" },
        take: 20,
        select: { authorName: true, body: true, createdAt: true },
      },
      attachments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
        },
      },
    },
  });

  if (!ticket) {
    return {
      success: false as const,
      message:
        "No ticket matches that reference number and email. Check both and try again.",
    };
  }

  return {
    success: true as const,
    ticket: {
      ...ticket,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
      comments: ticket.comments.map(comment => ({
        ...comment,
        createdAt: comment.createdAt.toISOString(),
      })),
      attachments: ticket.attachments.map(file => ({
        ...file,
        downloadToken: signAttachmentToken(file.id),
      })),
    },
  };
}

function formText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function submitPublicTicket(formData: FormData) {
  const limit = checkRateLimit(
    await requestKey("public-ticket-submit"),
    8,
    60 * 60 * 1000
  );

  if (!limit.allowed) {
    return {
      success: false as const,
      message: "Too many ticket submissions. Wait a few minutes and try again.",
    };
  }

  const parsed = publicTicketSchema.safeParse({
    requesterName: formText(formData, "requesterName"),
    requesterEmail: formText(formData, "requesterEmail"),
    requesterPhone: formText(formData, "requesterPhone"),
    departmentId: formText(formData, "departmentId"),
    branch: formText(formData, "branch"),
    anydeskAddress: formText(formData, "anydeskAddress"),
    description: formText(formData, "description"),
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message:
        "Please complete all required fields: name, email, phone, department, branch and description.",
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

  const department = await prisma.department.findFirst({
    where: { id: data.departmentId, isActive: true },
    select: { id: true },
  });

  if (!department) {
    return {
      success: false as const,
      message: "Please select a valid department.",
    };
  }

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
            department: { select: { name: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            action: "TICKET_SUBMITTED",
            module: "HELPDESK",
            entityType: "TICKET",
            entityId: created.id,
            description: `Public support request ${created.ticketNumber} submitted by ${data.requesterName}.`,
            metadata: {
              ticketNumber: created.ticketNumber,
              branch: data.branch,
              departmentId: data.departmentId,
              source: "PUBLIC_FORM",
            },
          },
        });

        return created;
      });

      revalidatePath("/tickets");
      revalidatePath("/");

      const attachments = await saveTicketAttachments({
        ticketId: ticket.id,
        files: attachmentCheck.files,
      });

      await notifyHelpdeskTeam({
        title: `New ticket ${ticket.ticketNumber}`,
        message: `${data.requesterName} · ${data.branch}`,
        href: "/tickets",
      });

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
        message: "Ticket submitted.",
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        submittedAt: ticket.createdAt.toISOString(),
        attachmentCount: attachments.saved,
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
            : "The ticket could not be submitted. Please try again.",
      };
    }
  }

  return {
    success: false as const,
    message: "The ticket could not be submitted. Please try again.",
  };
}
