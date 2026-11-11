import "dotenv/config";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing.");
}

const inputSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(190),
  password: z.string().min(12),
});

async function main() {
  const parsed = inputSchema.safeParse({
    fullName: process.env.ORBITDESK_ADMIN_NAME,
    email: process.env.ORBITDESK_ADMIN_EMAIL,
    password: process.env.ORBITDESK_ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    console.error("\\nAdministrator input validation failed:");
    for (const issue of parsed.error.issues) {
      console.error(`- ${issue.path.join(".")}: ${issue.message}`);
    }
    throw new Error("Correct the fields listed above and try again.");
  }

  const { fullName, email, password } = parsed.data;

  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password must not exceed 72 UTF-8 bytes.");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const existingAdmin = await prisma.user.count({
      where: { systemRole: "SUPER_ADMIN" },
    });

    if (existingAdmin > 0) {
      throw new Error(
        "An administrator already exists. Use the normal account management process."
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const normalizedEmail = email.toLowerCase();

    await prisma.$transaction(async (tx) => {
      const admin = await tx.user.create({
        data: {
          fullName,
          email: normalizedEmail,
          passwordHash,
          systemRole: "SUPER_ADMIN",
          accountStatus: "APPROVED",
          approvedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: "FIRST_ADMIN_CREATED",
          module: "AUTH",
          entityType: "User",
          entityId: admin.id,
          description: "Initial administrator created through local setup.",
        },
      });
    });

    console.log("\nOrbitDesk administrator created successfully.");
    console.log(`Name: ${fullName}`);
    console.log(`Email: ${normalizedEmail}`);
    console.log("Role: SUPER_ADMIN");
    console.log("Account status: APPROVED");
    console.log("\nYou can now use this account to sign in.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("\nAdministrator setup failed:", error.message);
  process.exitCode = 1;
});
