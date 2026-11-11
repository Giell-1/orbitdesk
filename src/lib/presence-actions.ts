"use server";

import "server-only";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

export async function heartbeatSession() {
  const token = (await cookies()).get("orbitdesk_session")?.value;

  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const session = await prisma.authSession.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      user: { select: { accountStatus: true } },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    session.user.accountStatus !== "APPROVED"
  ) return;

  await prisma.authSession.update({
    where: { id: session.id },
    data: { lastUsedAt: new Date() },
  });
}
