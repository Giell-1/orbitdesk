import "server-only";

import { prisma } from "./prisma";
import { getTicketSlaHours } from "./settings-keys";
import { notifyUsers } from "./notifications";
import { slaCutoff } from "./ticket-sla";

const HOUR_MS = 60 * 60 * 1000;
const MAX_TICKETS_PER_RUN = 100;

export type SlaAlertResult = {
  slaHours: number;
  checked: number;
  alerted: number;
  notifications: number;
};

/**
 * Finds unresolved tickets past the configured SLA, claims each one via
 * `slaAlertedAt` so overlapping runs cannot double-notify, then alerts the
 * assignee and every helpdesk manager.
 */
export async function runSlaAlerts(): Promise<SlaAlertResult> {
  const slaHours = await getTicketSlaHours();
  const now = new Date();
  const cutoff = slaCutoff(slaHours, now.getTime());

  const [overdue, managers] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        status: { notIn: ["RESOLVED", "CLOSED"] },
        createdAt: { lt: cutoff },
        slaAlertedAt: null,
      },
      orderBy: { createdAt: "asc" },
      take: MAX_TICKETS_PER_RUN,
      select: {
        id: true,
        ticketNumber: true,
        requesterName: true,
        priority: true,
        createdAt: true,
        assignedToId: true,
      },
    }),
    prisma.user.findMany({
      where: { accountStatus: "APPROVED", helpdeskRole: "MANAGER" },
      select: { id: true },
    }),
  ]);

  const managerIds = managers.map(manager => manager.id);
  let alerted = 0;
  let notifications = 0;

  for (const ticket of overdue) {
    // Claim the ticket first; a concurrent run that lost the race skips it.
    const claim = await prisma.ticket.updateMany({
      where: { id: ticket.id, slaAlertedAt: null },
      data: { slaAlertedAt: now },
    });

    if (claim.count === 0) continue;

    const recipients = new Set(managerIds);
    if (ticket.assignedToId) recipients.add(ticket.assignedToId);

    if (recipients.size === 0) {
      // Keep the claim so an unstaffed helpdesk does not rescan forever.
      alerted += 1;
      continue;
    }

    const hoursOpen = Math.max(
      slaHours,
      Math.floor((now.getTime() - ticket.createdAt.getTime()) / HOUR_MS)
    );

    await notifyUsers([...recipients], {
      title: `SLA breach: ${ticket.ticketNumber}`,
      message: `${ticket.requesterName} · ${
        ticket.priority.charAt(0) + ticket.priority.slice(1).toLowerCase()
      } priority · open ${hoursOpen}h against a ${slaHours}h SLA.`,
      href: "/tickets",
    });

    alerted += 1;
    notifications += recipients.size;
  }

  return { slaHours, checked: overdue.length, alerted, notifications };
}
