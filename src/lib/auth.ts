import "server-only";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { hashToken, isValidSessionToken } from "./tokens";

const COOKIE_NAME = "orbitdesk_session";
const SESSION_DAYS = 7;

export async function createUserSession(userId: string, remember = true) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  );

  await prisma.authSession.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      lastUsedAt: new Date(),
    },
  });

  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember ? { expires: expiresAt } : {}),
  });
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!isValidSessionToken(token)) {
    return null;
  }

  const tokenHash = hashToken(token);

  const session = await prisma.authSession.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          systemRole: true,
          accountStatus: true,
          assetRole: true,
          helpdeskRole: true,
        },
      },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    session.user.accountStatus !== "APPROVED"
  ) {
    // Rendering cannot mutate cookies; the stale cookie is replaced on the next
    // sign-in and removed by clearUserSession, so only the record is pruned here.
    await prisma.authSession.deleteMany({ where: { tokenHash } });
    return null;
  }

  return session.user;
}

export async function clearUserSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (isValidSessionToken(token)) {
    await prisma.authSession.deleteMany({
      where: { tokenHash: hashToken(token) },
    });
  }

  cookieStore.delete(COOKIE_NAME);
}

export async function requireAdministrator() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.systemRole !== "SUPER_ADMIN") {
    redirect("/workspace?error=admin-required");
  }

  return user;
}


/* --------------------------------------------------
   ORBITDESK — AUTHENTICATION AND MODULE AUTHORIZATION
-------------------------------------------------- */

/**
 * Requires an authenticated, approved account.
 */
export async function requireAuthenticatedUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

/**
 * Allows users who have an Asset Inventory role.
 * SUPER_ADMIN bypasses module-role checks.
 */
export async function requireAssetAccess() {
  const user = await requireAuthenticatedUser();

  if (user.systemRole !== "SUPER_ADMIN" && !user.assetRole) {
    redirect("/workspace?error=forbidden");
  }

  return user;
}

/**
 * Allows asset creation and management.
 * Assigned Asset Viewers are deliberately excluded.
 */
export async function requireAssetManagement() {
  const user = await requireAuthenticatedUser();

  const allowed =
    user.systemRole === "SUPER_ADMIN" ||
    user.assetRole === "ASSET_MANAGER" ||
    user.assetRole === "ADMINISTRATOR";

  if (!allowed) {
    redirect("/workspace?error=forbidden");
  }

  return user;
}

/**
 * Allows users with either Helpdesk role.
 */
export async function requireHelpdeskAccess() {
  const user = await requireAuthenticatedUser();

  if (
    user.systemRole !== "SUPER_ADMIN" &&
    !user.helpdeskRole
  ) {
    redirect("/workspace?error=forbidden");
  }

  return user;
}

/**
 * Allows Helpdesk Manager functions only.
 */
export async function requireHelpdeskManager() {
  const user = await requireAuthenticatedUser();

  if (
    user.systemRole !== "SUPER_ADMIN" &&
    user.helpdeskRole !== "MANAGER"
  ) {
    redirect("/workspace?error=forbidden");
  }

  return user;
}
