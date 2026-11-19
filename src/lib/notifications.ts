import "server-only";

import { prisma } from "./prisma";

type NotifyInput = {
  title: string;
  message: string;
  href?: string | null;
};

async function createNotifications(
  userIds: string[],
  input: NotifyInput
) {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (unique.length === 0) return;

  try {
    await prisma.notification.createMany({
      data: unique.map(userId => ({
        userId,
        title: input.title,
        message: input.message,
        href: input.href ?? null,
      })),
    });
  } catch (error) {
    // Notifications are advisory; they must never fail the underlying action.
    console.error("NOTIFICATION_CREATE_FAILURE", error);
  }
}

export async function notifyUser(userId: string, input: NotifyInput) {
  await createNotifications([userId], input);
}

export async function notifyUsers(userIds: string[], input: NotifyInput) {
  await createNotifications(userIds, input);
}

/** Notifies every approved helpdesk user, optionally excluding the actor. */
export async function notifyHelpdeskTeam(
  input: NotifyInput,
  options: { excludeUserIds?: string[] } = {}
) {
  try {
    const staff = await prisma.user.findMany({
      where: {
        accountStatus: "APPROVED",
        helpdeskRole: { not: null },
        ...(options.excludeUserIds?.length
          ? { id: { notIn: options.excludeUserIds } }
          : {}),
      },
      select: { id: true },
    });

    await createNotifications(
      staff.map(user => user.id),
      input
    );
  } catch (error) {
    console.error("NOTIFICATION_TEAM_LOOKUP_FAILURE", error);
  }
}
