import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readTicketAttachment } from "@/lib/ticket-attachments";
import { verifyAttachmentToken } from "@/lib/attachment-tokens";

function notFound() {
  return new Response("Attachment not found.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

/**
 * Serves a ticket attachment to helpdesk staff, or to a requester holding a
 * short-lived signed token issued by a successful public ticket lookup.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const attachment = await prisma.ticketAttachment.findUnique({
    where: { id },
    select: {
      fileName: true,
      storageKey: true,
      mimeType: true,
    },
  });

  if (!attachment) {
    return notFound();
  }

  const user = await getCurrentUser();
  const isHelpdeskStaff =
    !!user && (user.systemRole === "SUPER_ADMIN" || !!user.helpdeskRole);

  if (!isHelpdeskStaff) {
    const token = request.nextUrl.searchParams.get("token");

    if (!verifyAttachmentToken(id, token)) {
      return notFound();
    }
  }

  const file = await readTicketAttachment(attachment.storageKey);

  if (!file) {
    return notFound();
  }

  const asciiName = attachment.fileName.replace(/[^\x20-\x7e]/g, "_");
  const inline =
    attachment.mimeType.startsWith("image/") ||
    attachment.mimeType === "application/pdf";

  return new Response(new Uint8Array(file), {
    status: 200,
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Length": String(file.byteLength),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
        attachment.fileName
      )}`,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
