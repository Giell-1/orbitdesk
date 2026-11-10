"use server";

import "server-only";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { createUserSession, clearUserSession } from "./auth";

const registrationSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(190),
  password: z.string().min(12).max(72),
  confirmPassword: z.string().min(12).max(72),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(190),
  password: z.string().min(1).max(72),
});

export async function registerAction(formData: FormData) {
  const parsed = registrationSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    redirect("/register?error=invalid");
  }

  if (parsed.data.password !== parsed.data.confirmPassword) {
    redirect("/register?error=password-mismatch");
  }

  const { fullName, email, password } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    await prisma.user.create({
      data: {
        fullName,
        email: normalizedEmail,
        passwordHash,
        systemRole: "STAFF",
        accountStatus: "PENDING",
        // Roles deliberately remain unassigned.
        assetRole: null,
        helpdeskRole: null,
      },
    });
  } catch {
    // Do not reveal whether an email is already registered.
    redirect("/register?error=registration");
  }

  redirect("/register?success=1");
}

export async function loginAction(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    redirect("/login?error=invalid");
  }

  const email = parsed.data.email.toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      passwordHash: true,
      accountStatus: true,
      systemRole: true,
      assetRole: true,
      helpdeskRole: true,
    },
  });

  if (!user) {
    redirect("/login?error=invalid");
  }

  const passwordMatches = await bcrypt.compare(
    parsed.data.password,
    user.passwordHash
  );

  if (!passwordMatches) {
    redirect("/login?error=invalid");
  }

  if (user.accountStatus === "PENDING") {
    redirect("/login?error=pending");
  }

  if (user.accountStatus === "REJECTED") {
    redirect("/login?error=rejected");
  }

  if (user.accountStatus === "SUSPENDED") {
    redirect("/login?error=suspended");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  await createUserSession(user.id);

  if (user.systemRole === "SUPER_ADMIN") {
    redirect("/");
  }

  if (user.assetRole) {
    redirect("/assets");
  }

  if (user.helpdeskRole) {
    redirect("/tickets");
  }

  redirect("/workspace");
}

export async function logoutAction() {
  await clearUserSession();
  redirect("/login");
}
