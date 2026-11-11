"use server";

import "server-only";

import type { Prisma } from "../../generated/prisma/client";
import { getCurrentUser } from "./auth";
import { prisma } from "./prisma";

export type TicketNotificationSummary = {
  authorized: boolean;
  count: number;
  latestTicketNumber: string | null;
};

/**
 * Counts unresolved tickets created after the requester last viewed the
 * helpdesk. Used by the tab-title/favicon notifier; never exposes ticket
 * contents to a user without helpdesk access.
 */
export async function getTicketNotificationSummary(
  since: string
): Promise<TicketNotificationSummary> {
  const user = await getCurrentUser();

  if (
    !user ||
    (user.systemRole !== "SUPER_ADMIN" && !user.helpdeskRole)
  ) {
    return { authorized: false, count: 0, latestTicketNumber: null };
  }

  const sinceDate = new Date(since);

  if (Number.isNaN(sinceDate.getTime())) {
    return { authorized: true, count: 0, latestTicketNumber: null };
  }

  const where: Prisma.TicketWhereInput = {
    createdAt: { gt: sinceDate },
    status: { notIn: ["RESOLVED", "CLOSED"] },
  };

  const [count, latest] = await Promise.all([
    prisma.ticket.count({ where }),
    prisma.ticket.findFirst({
      where,
      orderBy: { createdAt: "desc" },
      select: { ticketNumber: true },
    }),
  ]);

  return {
    authorized: true,
    count,
    latestTicketNumber: latest?.ticketNumber ?? null,
  };
}
