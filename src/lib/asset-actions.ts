"use server";

import "server-only";

import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { requireAssetManagement } from "./auth";
import { ASSET_BRANCHES } from "./asset-constants";

function getValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().max(500).optional(),
});

const assetSchema = z.object({
  assetTag: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(150),
  categoryId: z.string().min(1),
  branch: z.enum(ASSET_BRANCHES),
  assignedToEmployeeId: z.string().optional(),
  brand: z.string().max(100).optional(),
  model: z.string().max(100).optional(),
  serialNumber: z.string().max(150).optional(),
  propertyNumber: z.string().max(100).optional(),
  purchaseDate: z.string().optional().refine(
    value => !value || !Number.isNaN(Date.parse(value))
  ),
  purchaseCost: z.string().optional().refine(
    value => !value || /^\d{1,10}(\.\d{1,2})?$/.test(value)
  ),
  warrantyExpiresAt: z.string().optional().refine(
    value => !value || !Number.isNaN(Date.parse(value))
  ),
  supplier: z.string().max(150).optional(),
  condition: z.enum(["NEW", "GOOD", "FAIR", "POOR"]),
  status: z.enum([
    "AVAILABLE",
    "UNDER_MAINTENANCE",
    "DEFECTIVE",
    "RETIRED",
    "DISPOSED",
  ]),
  notes: z.string().max(2000).optional(),
});

const updateSchema = z.object({
  assetId: z.string().min(1),
  name: z.string().trim().min(2).max(150),
  categoryId: z.string().min(1),
  branch: z.enum(ASSET_BRANCHES),
  brand: z.string().max(100).optional(),
  model: z.string().max(100).optional(),
  condition: z.enum(["NEW", "GOOD", "FAIR", "POOR"]),
  notes: z.string().max(2000).optional(),
});

export async function createAssetCategoryAction(formData: FormData) {
  const user = await requireAssetManagement();

  const parsed = categorySchema.safeParse({
    name: getValue(formData, "name"),
    description: getValue(formData, "description") || undefined,
  });

  if (!parsed.success) {
    redirect("/assets?error=invalid-category");
  }

  try {
    await prisma.$transaction(async tx => {
      const category = await tx.assetCategory.create({
        data: {
          name: parsed.data.name,
          description: parsed.data.description || null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_CATEGORY_CREATED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET_CATEGORY",
          entityId: category.id,
          description: `Created asset category ${category.name}.`,
        },
      });
    });
  } catch {
    redirect("/assets?error=category-exists");
  }

  revalidatePath("/assets");
  redirect("/assets?success=category-created");
}

export async function createAssetAction(formData: FormData) {
  const user = await requireAssetManagement();

  const parsed = assetSchema.safeParse({
    assetTag: getValue(formData, "assetTag"),
    name: getValue(formData, "name"),
    categoryId: getValue(formData, "categoryId"),
    branch: getValue(formData, "branch"),
    assignedToEmployeeId: getValue(formData, "assignedToEmployeeId") || undefined,
    brand: getValue(formData, "brand") || undefined,
    model: getValue(formData, "model") || undefined,
    serialNumber: getValue(formData, "serialNumber") || undefined,
    propertyNumber: getValue(formData, "propertyNumber") || undefined,
    purchaseDate: getValue(formData, "purchaseDate") || undefined,
    purchaseCost: getValue(formData, "purchaseCost") || undefined,
    warrantyExpiresAt: getValue(formData, "warrantyExpiresAt") || undefined,
    supplier: getValue(formData, "supplier") || undefined,
    condition: getValue(formData, "condition"),
    status: getValue(formData, "status"),
    notes: getValue(formData, "notes") || undefined,
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      success: false as const,
      code: "validation",
      field: issue?.path.join(".") || "Asset Information",
      message: issue?.message || "Please check the required asset information.",
    };
  }

  const data = parsed.data;

  try {
    const category = await prisma.assetCategory.findFirst({
      where: { id: data.categoryId, isActive: true },
      select: { id: true },
    });

    if (!category) {
      return {
        success: false as const,
        code: "category",
        field: "Category",
        message: "The selected category does not exist or is inactive. Please choose another category.",
      };
    }

    const custodian = data.assignedToEmployeeId
      ? await prisma.employee.findFirst({
          where: { id: data.assignedToEmployeeId, isActive: true },
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            departmentId: true,
          },
        })
      : null;

    if (data.assignedToEmployeeId && !custodian) {
      return {
        success: false as const,
        code: "custodian",
        field: "Employee Custodian",
        message: "The selected employee is inactive or unavailable. Please choose an active employee.",
      };
    }

    const duplicateTag = await prisma.asset.findUnique({
      where: { assetTag: data.assetTag },
      select: { id: true },
    });

    if (duplicateTag) {
      return {
        success: false as const,
        code: "duplicate",
        field: "Asset Tag",
        message: `Asset tag "${data.assetTag}" is already registered. Please enter a different tag.`,
      };
    }

    if (data.serialNumber) {
      const duplicateSerial = await prisma.asset.findUnique({
        where: { serialNumber: data.serialNumber },
        select: { id: true },
      });

      if (duplicateSerial) {
        return {
          success: false as const,
          code: "duplicate",
          field: "Serial Number",
          message: `Serial number "${data.serialNumber}" is already registered.`,
        };
      }
    }

    if (data.propertyNumber) {
      const duplicateProperty = await prisma.asset.findUnique({
        where: { propertyNumber: data.propertyNumber },
        select: { id: true },
      });

      if (duplicateProperty) {
        return {
          success: false as const,
          code: "duplicate",
          field: "Property Number",
          message: `Property number "${data.propertyNumber}" is already in use.`,
        };
      }
    }

    await prisma.$transaction(async tx => {
      const asset = await tx.asset.create({
        data: {
          assetTag: data.assetTag,
          name: data.name,
          categoryId: data.categoryId,
          branch: data.branch,
          departmentId: custodian?.departmentId ?? null,
          brand: data.brand || null,
          model: data.model || null,
          serialNumber: data.serialNumber || null,
          propertyNumber: data.propertyNumber || null,
          purchaseDate: data.purchaseDate
            ? new Date(`${data.purchaseDate}T00:00:00.000Z`)
            : null,
          purchaseCost: data.purchaseCost || null,
          warrantyExpiresAt: data.warrantyExpiresAt
            ? new Date(`${data.warrantyExpiresAt}T00:00:00.000Z`)
            : null,
          supplier: data.supplier || null,
          condition: data.condition,
          status: custodian ? "ASSIGNED" : data.status,
          notes: data.notes || null,
          createdById: user.id,
        },
      });

      if (custodian) {
        const assignmentData: Prisma.AssetAssignmentUncheckedCreateInput = {
          assetId: asset.id,
          assignedToEmployeeId: custodian.id,
          assignedToId: null,
          assignedById: user.id,
          status: "ACTIVE",
          notes: "Initial custodian assigned during asset registration.",
        };

        await tx.assetAssignment.create({
          data: assignmentData,
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_CREATED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET",
          entityId: asset.id,
          description: custodian
            ? `Registered ${asset.assetTag} and assigned it to ${custodian.fullName}.`
            : `Registered asset ${asset.assetTag}: ${asset.name}.`,
          metadata: {
            assetTag: asset.assetTag,
            categoryId: asset.categoryId,
            branch: asset.branch,
            custodianEmployeeId: custodian?.id ?? null,
          },
        },
      });
    });

    revalidatePath("/assets");
    revalidatePath("/employees");

    return {
      success: true as const,
      code: "created",
      message: "Asset successfully registered.",
    };
  } catch (error) {
    console.error("ASSET_REGISTRATION_FAILURE", error);

    const dbError = error as {
      code?: string;
      meta?: { target?: unknown };
    };

    const target = JSON.stringify(dbError.meta?.target ?? "").toLowerCase();

    if (dbError.code === "P2002") {
      if (target.includes("assettag")) {
        return {
          success: false as const,
          code: "duplicate",
          field: "Asset Tag",
          message: "This asset tag has already been registered. Please use another tag.",
        };
      }

      if (target.includes("serialnumber")) {
        return {
          success: false as const,
          code: "duplicate",
          field: "Serial Number",
          message: "This serial number is already registered to another asset.",
        };
      }

      if (target.includes("propertynumber")) {
        return {
          success: false as const,
          code: "duplicate",
          field: "Property Number",
          message: "This property number is already in use.",
        };
      }

      return {
        success: false as const,
        code: "duplicate",
        field: "Asset Information",
        message: "One of the unique asset details is already in use. Check the asset tag, serial number, and property number.",
      };
    }

    if (dbError.code === "P2003") {
      return {
        success: false as const,
        code: "relationship",
        field: "Category or Employee",
        message: "A selected category or employee reference is invalid. Please review these selections.",
      };
    }

    return {
      success: false as const,
      code: "database",
      field: "Database",
      message: "The database could not save this asset. Your form details have been retained. Please try again or contact the system administrator.",
    };
  }
}

export async function updateAssetAction(formData: FormData) {
  const user = await requireAssetManagement();

  const parsed = updateSchema.safeParse({
    assetId: getValue(formData, "assetId"),
    name: getValue(formData, "name"),
    categoryId: getValue(formData, "categoryId"),
    branch: getValue(formData, "branch"),
    brand: getValue(formData, "brand") || undefined,
    model: getValue(formData, "model") || undefined,
    condition: getValue(formData, "condition"),
    notes: getValue(formData, "notes") || undefined,
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];

    return {
      success: false as const,
      message: issue?.message || "Please check the asset information.",
      field: issue?.path.join(".") || "Asset Details",
    };
  }

  const data = parsed.data;

  try {
    const existing = await prisma.asset.findFirst({
      where: {
        id: data.assetId,
        archivedAt: null,
      },
      select: {
        id: true,
        assetTag: true,
      },
    });

    if (!existing) {
      return {
        success: false as const,
        message: "This asset no longer exists or has been archived. Refresh the inventory.",
        field: "Asset Record",
      };
    }

    const category = await prisma.assetCategory.findFirst({
      where: {
        id: data.categoryId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!category) {
      return {
        success: false as const,
        message: "The selected category is unavailable. Choose another category.",
        field: "Category",
      };
    }

    await prisma.$transaction(async tx => {
      await tx.asset.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          categoryId: data.categoryId,
          branch: data.branch,
          brand: data.brand || null,
          model: data.model || null,
          condition: data.condition,
          notes: data.notes || null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_UPDATED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET",
          entityId: existing.id,
          description: `Updated details for asset ${existing.assetTag}.`,
          metadata: {
            assetTag: existing.assetTag,
            categoryId: data.categoryId,
            branch: data.branch,
          },
        },
      });
    });

    revalidatePath("/assets");

    return {
      success: true as const,
      message: "Asset details successfully updated.",
    };
  } catch (error) {
    console.error("ASSET_UPDATE_FAILURE", error);

    const dbError = error as { code?: string };

    return {
      success: false as const,
      message:
        dbError.code === "P2003"
          ? "The selected category is no longer available. Refresh and try again."
          : "The asset could not be updated. Your changes have not been confirmed. Please review and try again.",
      field: dbError.code === "P2003" ? "Category" : "Database",
    };
  }
}



/** Load a serializable asset inventory snapshot for the embedded administrator dashboard. */
export async function getAssetInventoryDashboardData() {
  await requireAssetManagement();

  const activeAssets = { archivedAt: null };
  const [assets, total, available, assigned, underMaintenance, categories, employees, activeEmployees] =
    await Promise.all([
      prisma.asset.findMany({
        where: activeAssets,
        orderBy: { updatedAt: "desc" },
        take: 500,
        include: {
          category: { select: { name: true } },
          assignments: {
            where: { status: "ACTIVE" },
            orderBy: { assignedAt: "desc" },
            take: 1,
            include: {
              assignedToEmployee: {
                select: { fullName: true, isActive: true },
              },
              assignedTo: { select: { fullName: true } },
            },
          },
        },
      }),
      prisma.asset.count({ where: activeAssets }),
      prisma.asset.count({ where: { ...activeAssets, status: "AVAILABLE" } }),
      prisma.asset.count({ where: { ...activeAssets, status: "ASSIGNED" } }),
      prisma.asset.count({ where: { ...activeAssets, status: "UNDER_MAINTENANCE" } }),
      prisma.assetCategory.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.employee.findMany({
        where: { isActive: true },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          fullName: true,
          employeeId: true,
          department: { select: { name: true } },
        },
      }),
      prisma.employee.count({ where: { isActive: true } }),
    ]);

  return {
    total,
    available,
    assigned,
    underMaintenance,
    activeEmployees,
    categories,
    employees: employees.map(employee => ({
      id: employee.id,
      fullName: employee.fullName,
      employeeId: employee.employeeId,
      departmentName: employee.department?.name ?? null,
    })),
    assets: assets.map(asset => {
      const assignment = asset.assignments[0] ?? null;
      const employee = assignment?.assignedToEmployee ?? null;
      const legacyUser = assignment?.assignedTo ?? null;

      return {
        id: asset.id,
        assetTag: asset.assetTag,
        name: asset.name,
        categoryId: asset.categoryId,
        categoryName: asset.category.name,
        brand: asset.brand,
        model: asset.model,
        serialNumber: asset.serialNumber,
        branch: asset.branch,
        condition: asset.condition,
        status: asset.status,
        notes: asset.notes,
        custodianName: employee?.fullName ?? legacyUser?.fullName ?? "",
        custodianEmployeeStatus: employee?.isActive ?? null,
        updatedAt: asset.updatedAt.toISOString(),
      };
    }),
  };
}

/** Create an asset category without redirecting away from the embedded dashboard. */
export async function createAssetCategoryDashboardAction(formData: FormData) {
  const user = await requireAssetManagement();
  const parsed = categorySchema.safeParse({
    name: getValue(formData, "name"),
    description: getValue(formData, "description") || undefined,
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Please provide a valid category name.",
    };
  }

  try {
    const category = await prisma.$transaction(async tx => {
      const created = await tx.assetCategory.create({
        data: {
          name: parsed.data.name,
          description: parsed.data.description || null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_CATEGORY_CREATED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET_CATEGORY",
          entityId: created.id,
          description: `Created asset category ${created.name}.`,
        },
      });

      return created;
    });

    revalidatePath("/assets");
    revalidatePath("/");
    return { success: true as const, message: `Category ${category.name} was created.` };
  } catch (error) {
    const dbError = error as { code?: string };
    if (dbError.code === "P2002") {
      return { success: false as const, message: "That category name already exists." };
    }
    console.error("ASSET_DASHBOARD_CATEGORY_FAILURE", error);
    return { success: false as const, message: "The category could not be saved. Please try again." };
  }
}
