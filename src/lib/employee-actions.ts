"use server";

import "server-only";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { requireAssetManagement, requireAdministrator } from "./auth";
import { ASSET_BRANCHES } from "./asset-constants";

const employeeSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  employeeId: z.string().trim().max(50).optional().default(""),
  email: z.string().trim().max(190).email().or(z.literal("")).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  branch: z.enum(ASSET_BRANCHES).or(z.literal("")).optional().default(""),
  departmentId: z.string().trim().max(100).optional().default(""),
});

const updateEmployeeSchema = employeeSchema.extend({
  id: z.string().min(1),
});

const toggleEmployeeSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
});

const departmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

const linkSchema = z.object({
  employeeId: z.string().min(1),
  userId: z.string().min(1),
});

async function validateDepartment(departmentId: string) {
  if (!departmentId) return true;

  const department = await prisma.department.findFirst({
    where: { id: departmentId, isActive: true },
    select: { id: true },
  });

  return Boolean(department);
}

function employeeData(data: z.infer<typeof employeeSchema>) {
  return {
    fullName: data.fullName,
    employeeId: data.employeeId || null,
    email: data.email || null,
    phone: data.phone || null,
    branch: data.branch || null,
    departmentId: data.departmentId || null,
  };
}

function refreshEmployeePages() {
  revalidatePath("/employees");
  revalidatePath("/assets");
  revalidatePath("/");
}

/**
 * Employee directory data.
 * Accessible only to authorized Asset personnel.
 */
export async function getEmployeeDirectoryData() {
  await requireAssetManagement();

  const [records, departments] = await Promise.all([
    prisma.employee.findMany({
      orderBy: [
        { isActive: "desc" },
        { fullName: "asc" },
      ],
      include: {
        department: {
          select: { name: true },
        },
        assignments: {
          where: { status: "ACTIVE" },
          select: { id: true },
        },
      },
    }),

    prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const employees = records.map(({ assignments, linkedUserId, ...employee }) => ({
    ...employee,
    activeAssetCount: assignments.length,
    hasLinkedAccount: Boolean(linkedUserId),
  }));

  return { employees, departments };
}

/**
 * Create an employee without creating a login account.
 */
export async function createEmployeeAction(input: unknown) {
  const actor = await requireAssetManagement();
  const parsed = employeeSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Please check the employee information." };
  }

  const data = parsed.data;

  if (!(await validateDepartment(data.departmentId))) {
    return { success: false, message: "The selected department is unavailable." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const employee = await tx.employee.create({
        data: employeeData(data),
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "EMPLOYEE_CREATED",
          module: "ASSET_INVENTORY",
          entityType: "Employee",
          entityId: employee.id,
          description: `Created Employee Directory record for ${employee.fullName}.`,
        },
      });
    });

    refreshEmployeePages();

    return { success: true, message: "Employee successfully added." };
  } catch {
    return {
      success: false,
      message: "Unable to add employee. Check for duplicate employee IDs or email addresses.",
    };
  }
}

/**
 * Update employee details.
 * Account links are deliberately excluded from this action.
 */
export async function updateEmployeeAction(input: unknown) {
  const actor = await requireAssetManagement();
  const parsed = updateEmployeeSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Please check the employee information." };
  }

  const { id, ...data } = parsed.data;

  if (!(await validateDepartment(data.departmentId))) {
    return { success: false, message: "The selected department is unavailable." };
  }

  const existing = await prisma.employee.findUnique({
    where: { id },
    select: { id: true, fullName: true },
  });

  if (!existing) {
    return { success: false, message: "Employee record not found." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const employee = await tx.employee.update({
        where: { id },
        data: employeeData(data),
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "EMPLOYEE_UPDATED",
          module: "ASSET_INVENTORY",
          entityType: "Employee",
          entityId: employee.id,
          description: `Updated Employee Directory record for ${employee.fullName}.`,
        },
      });
    });

    refreshEmployeePages();

    return { success: true, message: "Employee details successfully updated." };
  } catch {
    return {
      success: false,
      message: "Unable to update employee. Check for duplicate employee IDs or email addresses.",
    };
  }
}

/**
 * Activate or deactivate an employee.
 * Historical asset assignments are never deleted.
 */
export async function setEmployeeActiveAction(input: unknown) {
  const actor = await requireAssetManagement();
  const parsed = toggleEmployeeSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Invalid employee status request." };
  }

  const existing = await prisma.employee.findUnique({
    where: { id: parsed.data.id },
    select: { id: true, fullName: true, isActive: true },
  });

  if (!existing) {
    return { success: false, message: "Employee record not found." };
  }

  if (existing.isActive === parsed.data.isActive) {
    return { success: true, message: "Employee status is already up to date." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: existing.id },
        data: { isActive: parsed.data.isActive },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: parsed.data.isActive
            ? "EMPLOYEE_ACTIVATED"
            : "EMPLOYEE_DEACTIVATED",
          module: "ASSET_INVENTORY",
          entityType: "Employee",
          entityId: existing.id,
          description: `${parsed.data.isActive ? "Activated" : "Deactivated"} employee ${existing.fullName}.`,
        },
      });
    });

    refreshEmployeePages();

    return {
      success: true,
      message: parsed.data.isActive
        ? "Employee successfully activated."
        : "Employee deactivated. Assignment history has been preserved.",
    };
  } catch {
    return { success: false, message: "Unable to update employee status." };
  }
}

/**
 * Create a department for use in the Employee Directory.
 */
export async function createEmployeeDepartmentAction(input: unknown) {
  const actor = await requireAssetManagement();
  const parsed = departmentSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Department name must contain 2–100 characters." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const department = await tx.department.create({
        data: { name: parsed.data.name },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "DEPARTMENT_CREATED",
          module: "ASSET_INVENTORY",
          entityType: "Department",
          entityId: department.id,
          description: `Created department ${department.name}.`,
        },
      });
    });

    refreshEmployeePages();

    return { success: true, message: "Department successfully created." };
  } catch {
    return {
      success: false,
      message: "Unable to create department. The department name may already exist.",
    };
  }
}

/**
 * Return approved login accounts that do not have an Employee link.
 * Only the Super Admin can access this list.
 */
export async function getAvailableEmployeeAccounts() {
  await requireAdministrator();

  return prisma.user.findMany({
    where: {
      accountStatus: "APPROVED",
      employeeProfile: { is: null },
    },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      fullName: true,
      email: true,
      assetRole: true,
      helpdeskRole: true,
    },
  });
}

/**
 * Link an existing approved login account to an Employee.
 * This never creates an account or changes its permissions.
 */
export async function linkEmployeeAccountAction(input: unknown) {
  const actor = await requireAdministrator();
  const parsed = linkSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Invalid employee or account selection." };
  }

  const { employeeId, userId } = parsed.data;

  const [employee, account] = await Promise.all([
    prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, fullName: true, isActive: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        accountStatus: true,
        employeeProfile: { select: { id: true } },
      },
    }),
  ]);

  if (!employee || !employee.isActive) {
    return { success: false, message: "Active employee record not found." };
  }

  if (!account || account.accountStatus !== "APPROVED") {
    return { success: false, message: "Only approved accounts can be linked." };
  }

  if (account.employeeProfile && account.employeeProfile.id !== employeeId) {
    return { success: false, message: "This account is already linked to another employee." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: employeeId },
        data: { linkedUserId: userId },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "EMPLOYEE_ACCOUNT_LINKED",
          module: "USER_MANAGEMENT",
          entityType: "Employee",
          entityId: employeeId,
          description: `Linked the account of ${account.fullName} to employee ${employee.fullName}.`,
        },
      });
    });

    refreshEmployeePages();

    return { success: true, message: "Account successfully linked to employee." };
  } catch {
    return { success: false, message: "Unable to link this account." };
  }
}

/**
 * Unlinking does not delete or suspend the login account.
 */
export async function unlinkEmployeeAccountAction(input: unknown) {
  const actor = await requireAdministrator();
  const parsed = z.object({ employeeId: z.string().min(1) }).safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Invalid employee selection." };
  }

  const employee = await prisma.employee.findUnique({
    where: { id: parsed.data.employeeId },
    select: { id: true, fullName: true, linkedUserId: true },
  });

  if (!employee) {
    return { success: false, message: "Employee record not found." };
  }

  if (!employee.linkedUserId) {
    return { success: false, message: "This employee has no linked account." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: employee.id },
        data: { linkedUserId: null },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "EMPLOYEE_ACCOUNT_UNLINKED",
          module: "USER_MANAGEMENT",
          entityType: "Employee",
          entityId: employee.id,
          description: `Unlinked the login account from employee ${employee.fullName}.`,
        },
      });
    });

    refreshEmployeePages();

    return {
      success: true,
      message: "Account unlinked. The login account itself was not changed.",
    };
  } catch {
    return { success: false, message: "Unable to unlink this account." };
  }
}
