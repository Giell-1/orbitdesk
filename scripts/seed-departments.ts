import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

/**
 * Departments used across assets, employees and helpdesk. Safe to re-run:
 * existing rows are only re-activated, never duplicated or renamed.
 */
const DEPARTMENTS = [
  "Asset",
  "Human Resource",
  "Marketing",
  "Membership",
  "Accounting",
  "Finance",
  "Collection",
  "Loans",
];

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing.");
}

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    for (const name of DEPARTMENTS) {
      await prisma.department.upsert({
        where: { name },
        update: { isActive: true },
        create: { name },
      });
    }

    const rows = await prisma.department.findMany({ orderBy: { name: "asc" } });

    console.log(`\nDepartments ready (${rows.length} total):`);
    for (const row of rows) {
      console.log(`- ${row.name}${row.isActive ? "" : " (inactive)"}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("\nDepartment seed failed:", error.message);
  process.exitCode = 1;
});
