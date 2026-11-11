import "server-only";

import { prisma } from "./prisma";

function nextTicketNumber(existingNumber: string | null | undefined) {
  const year = new Date().getFullYear();
  const prefix = `TKT-${year}-`;
  const sequence = existingNumber
    ? Number(existingNumber.slice(prefix.length))
    : 0;
  const next = Number.isFinite(sequence) ? sequence + 1 : 1;

  return `${prefix}${String(next).padStart(4, "0")}`;
}

export async function generateTicketNumber() {
  const year = new Date().getFullYear();
  const prefix = `TKT-${year}-`;

  const lastTicket = await prisma.ticket.findFirst({
    where: { ticketNumber: { startsWith: prefix } },
    orderBy: { ticketNumber: "desc" },
    select: { ticketNumber: true },
  });

  return nextTicketNumber(lastTicket?.ticketNumber);
}
