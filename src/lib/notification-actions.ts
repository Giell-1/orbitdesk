"use server";

import "server-only";

import { getCurrentUser } from "./auth";
import { prisma } from "./prisma";

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationCenterData = {
  authorized: boolean;
  unread: number;
  items: AppNotification[];
};

const EMPTY: NotificationCenterData = {
  authorized: false,
  unread: 0,
  items: [],
};

export async function getNotificationCenter(): Promise<NotificationCenterData> {
  const user = await getCurrentUser();

  if (!user) return EMPTY;

  const [unread, rows] = await Promise.all([
    prisma.notification.count({
      where: { userId: user.id, readAt: null },
    }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        message: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    authorized: true,
    unread,
    items: rows.map(row => ({
      ...row,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function markNotificationRead(notificationId: string) {
  const user = await getCurrentUser();
  if (!user) return { success: false as const };

  await prisma.notification.updateMany({
    where: { id: notificationId, userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });

  return { success: true as const };
}

export async function markAllNotificationsRead() {
  const user = await getCurrentUser();
  if (!user) return { success: false as const };

  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });

  return { success: true as const };
}
