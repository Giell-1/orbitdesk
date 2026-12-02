"use server";

import "server-only";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { createUserSession, clearUserSession } from "./auth";
import { checkRateLimit, requestKey } from "./rate-limit";
import { loginSchema, registrationSchema } from "./auth-schemas";

export async function registerAction(formData: FormData) {
  const limit = checkRateLimit(
    await requestKey("register"),
    5,
    60 * 60 * 1000
  );

  if (!limit.allowed) {
    redirect("/register?error=rate-limit");
  }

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
  const remember = formData.get("remember") === "on";
  const limit = checkRateLimit(
    await requestKey("login"),
    30,
    10 * 60 * 1000
  );

  if (!limit.allowed) {
    redirect("/login?error=rate-limit");
  }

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

  await createUserSession(user.id, remember);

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
