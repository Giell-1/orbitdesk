import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "./prisma";
import {
  ATTACHMENT_MIME_EXTENSIONS,
  MAX_ATTACHMENTS_PER_UPLOAD,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_FILENAME_LENGTH,
  formatFileSize,
} from "./attachment-constants";

export type AttachmentValidation =
  | { ok: true; files: File[] }
  | { ok: false; message: string };

function storageRoot() {
  return path.resolve(
    /*turbopackIgnore: true*/
    process.env.TICKET_ATTACHMENT_DIR ??
      path.join(process.cwd(), "storage", "ticket-attachments")
  );
}

function sanitizeFileName(name: string) {
  const base = path.basename(name).replace(/[\u0000-\u001f<>:"/\\|?*]/g, "_");
  return (base.trim() || "attachment").slice(0, MAX_ATTACHMENT_FILENAME_LENGTH);
}

/** Reads File entries from a server-action FormData payload. */
export function collectAttachmentFiles(formData: FormData) {
  return formData
    .getAll("attachments")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

export function validateAttachments(files: File[]): AttachmentValidation {
  if (files.length > MAX_ATTACHMENTS_PER_UPLOAD) {
    return {
      ok: false,
      message: `Attach at most ${MAX_ATTACHMENTS_PER_UPLOAD} files per upload.`,
    };
  }

  for (const file of files) {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return {
        ok: false,
        message: `"${file.name}" is ${formatFileSize(
          file.size
        )}. The limit is ${formatFileSize(MAX_ATTACHMENT_BYTES)} per file.`,
      };
    }

    if (!ATTACHMENT_MIME_EXTENSIONS[file.type]) {
      return {
        ok: false,
        message: `"${file.name}" is not a supported file type. Use an image, PDF, text, CSV, ZIP, DOCX or XLSX file.`,
      };
    }
  }

  return { ok: true, files };
}

/** Resolves a stored key inside the attachment root, rejecting traversal. */
export function resolveAttachmentPath(storageKey: string) {
  const root = storageRoot();
  const target = path.resolve(root, storageKey);

  if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
    return null;
  }

  return target;
}

/**
 * Writes validated attachments to disk and records them against the ticket.
 * Files that fail to write are skipped; the ticket itself is never rolled back.
 */
export async function saveTicketAttachments(options: {
  ticketId: string;
  files: File[];
  uploadedById?: string | null;
}) {
  const { ticketId, files, uploadedById = null } = options;

  if (files.length === 0) return { saved: 0, failed: 0 };

  const directory = path.join(storageRoot(), ticketId);
  await mkdir(directory, { recursive: true });

  let saved = 0;

  for (const file of files) {
    const extension = ATTACHMENT_MIME_EXTENSIONS[file.type] ?? "";
    const storageKey = `${ticketId}/${randomUUID()}${extension}`;
    const target = resolveAttachmentPath(storageKey);

    if (!target) continue;

    try {
      await writeFile(
        /*turbopackIgnore: true*/ target,
        Buffer.from(await file.arrayBuffer())
      );

      await prisma.ticketAttachment.create({
        data: {
          ticketId,
          uploadedById,
          fileName: sanitizeFileName(file.name),
          storageKey,
          mimeType: file.type,
          sizeBytes: file.size,
        },
      });

      saved += 1;
    } catch (error) {
      console.error("TICKET_ATTACHMENT_SAVE_FAILURE", error);
      await unlink(target).catch(() => undefined);
    }
  }

  return { saved, failed: files.length - saved };
}

export async function readTicketAttachment(storageKey: string) {
  const target = resolveAttachmentPath(storageKey);
  if (!target) return null;

  try {
    return await readFile(/*turbopackIgnore: true*/ target);
  } catch {
    return null;
  }
}
