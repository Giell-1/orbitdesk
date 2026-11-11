"use server";

import "server-only";

import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { requireAssetAccess, requireAssetManagement } from "./auth";
import {
  ASSET_BRANCHES,
  ASSET_CONDITIONS,
  ASSET_LIFECYCLE_STATUSES,
} from "./asset-constants";
import {
  DEFAULT_ASSET_FILTERS,
  parseAssetInventoryFilters,
  queryAssetInventory,
  type AssetInventoryFilters,
  type AssetInventoryPage,
} from "./asset-inventory";
import { estimateAssetValuation } from "./asset-valuation";

type AssetSessionUser = {
  id: string;
  fullName: string;
  systemRole: string;
  assetRole: string | null;
};

function getValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function canManageAssets(user: AssetSessionUser) {
  return (
    user.systemRole === "SUPER_ADMIN" ||
    user.assetRole === "ASSET_MANAGER" ||
    user.assetRole === "ADMINISTRATOR"
  );
}

export async function getViewerEmployeeId(userId: string) {
  const employee = await prisma.employee.findFirst({
    where: { linkedUserId: userId },
    select: { id: true },
  });
  return employee?.id ?? null;
}

function refreshAssetViews() {
  revalidatePath("/assets");
  revalidatePath("/");
  revalidatePath("/assignments");
  revalidatePath("/employees");
}

const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters.").max(80),
  description: z.string().trim().max(500).optional(),
});

const assetDate = z
  .string()
  .optional()
  .refine(value => !value || !Number.isNaN(Date.parse(value)), "Enter a valid date.");

const assetSchema = z
  .object({
    assetTag: z.string().trim().min(2, "Asset tag is required.").max(50),
    name: z.string().trim().min(2, "Asset name is required.").max(150),
    categoryId: z.string().min(1, "Select a category."),
    branch: z.enum(ASSET_BRANCHES, { message: "Select a branch." }),
    departmentId: z.string().optional(),
    assignedToEmployeeId: z.string().optional(),
    brand: z.string().max(100).optional(),
    model: z.string().max(100).optional(),
    serialNumber: z.string().max(150).optional(),
    propertyNumber: z.string().max(100).optional(),
    purchaseDate: assetDate,
    purchaseCost: z
      .string()
      .optional()
      .refine(
        value => !value || /^\d{1,10}(\.\d{1,2})?$/.test(value),
        "Enter a valid purchase cost with up to two decimal places."
      ),
    warrantyExpiresAt: assetDate,
    supplier: z.string().max(150).optional(),
    location: z.string().max(150).optional(),
    condition: z.enum(ASSET_CONDITIONS, { message: "Select a condition." }),
    status: z.enum(ASSET_LIFECYCLE_STATUSES, {
      message: "Select a valid starting status.",
    }),
    notes: z.string().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purchaseDate && new Date(data.purchaseDate) > new Date()) {
      ctx.addIssue({
        code: "custom",
        path: ["purchaseDate"],
        message: "Purchase date cannot be in the future.",
      });
    }
    if (
      data.purchaseDate &&
      data.warrantyExpiresAt &&
      new Date(data.warrantyExpiresAt) < new Date(data.purchaseDate)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["warrantyExpiresAt"],
        message: "Warranty expiration cannot be before the purchase date.",
      });
    }
  });

const updateSchema = z
  .object({
    assetId: z.string().min(1),
    name: z.string().trim().min(2, "Asset name is required.").max(150),
    categoryId: z.string().min(1, "Select a category."),
    branch: z.enum(ASSET_BRANCHES, { message: "Select a branch." }),
    departmentId: z.string().optional(),
    brand: z.string().max(100).optional(),
    model: z.string().max(100).optional(),
    serialNumber: z.string().max(150).optional(),
    propertyNumber: z.string().max(100).optional(),
    purchaseDate: assetDate,
    purchaseCost: z
      .string()
      .optional()
      .refine(
        value => !value || /^\d{1,10}(\.\d{1,2})?$/.test(value),
        "Enter a valid purchase cost with up to two decimal places."
      ),
    warrantyExpiresAt: assetDate,
    supplier: z.string().max(150).optional(),
    location: z.string().max(150).optional(),
    condition: z.enum(ASSET_CONDITIONS, { message: "Select a condition." }),
    notes: z.string().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purchaseDate && new Date(data.purchaseDate) > new Date()) {
      ctx.addIssue({
        code: "custom",
        path: ["purchaseDate"],
        message: "Purchase date cannot be in the future.",
      });
    }
    if (
      data.purchaseDate &&
      data.warrantyExpiresAt &&
      new Date(data.warrantyExpiresAt) < new Date(data.purchaseDate)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["warrantyExpiresAt"],
        message: "Warranty expiration cannot be before the purchase date.",
      });
    }
  });

type DbError = { code?: string; meta?: { target?: unknown } };

function duplicateMessage(error: unknown) {
  const dbError = error as DbError;
  if (dbError.code !== "P2002") return null;
  const target = JSON.stringify(dbError.meta?.target ?? "").toLowerCase();

  if (target.includes("assettag") || target.includes("asset_assetTag".toLowerCase())) {
    return {
      field: "Asset Tag",
      message: "This asset tag is already registered. Please use another tag.",
    };
  }
  if (target.includes("serialnumber")) {
    return {
      field: "Serial Number",
      message: "This serial number is already registered to another asset.",
    };
  }
  if (target.includes("propertynumber")) {
    return {
      field: "Property Number",
      message: "This property number is already in use.",
    };
  }
  return {
    field: "Asset Information",
    message:
      "One of the unique asset details is already in use. Check the asset tag, serial number, and property number.",
  };
}

async function findDuplicate(
  field: "assetTag" | "serialNumber" | "propertyNumber",
  value: string,
  excludeId?: string
) {
  if (!value) return null;
  return prisma.asset.findFirst({
    where: {
      [field]: { equals: value, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, assetTag: true },
  });
}

function validationFailure(issue: z.ZodError) {
  const first = issue.issues[0];
  return {
    success: false as const,
    code: "validation",
    field: first?.path.join(".") || "Asset Information",
    message: first?.message || "Please check the required asset information.",
  };
}

export async function createAssetCategoryAction(formData: FormData) {
  const user = await requireAssetManagement();
  const parsed = categorySchema.safeParse({
    name: getValue(formData, "name"),
    description: getValue(formData, "description") || undefined,
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Enter a valid category name.",
    };
  }

  const duplicate = await prisma.assetCategory.findFirst({
    where: {
      name: { equals: parsed.data.name, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (duplicate) {
    return { success: false as const, message: "That category name already exists." };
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
          metadata: { name: created.name },
        },
      });

      return created;
    });

    refreshAssetViews();
    return {
      success: true as const,
      message: `Category ${category.name} was created.`,
    };
  } catch (error) {
    const duplicateError = duplicateMessage(error);
    return {
      success: false as const,
      message:
        duplicateError?.message ?? "The category could not be saved. Please try again.",
    };
  }
}

export async function updateAssetCategoryAction(formData: FormData) {
  const user = await requireAssetManagement();
  const parsed = categorySchema.safeParse({
    id: getValue(formData, "id"),
    name: getValue(formData, "name"),
    description: getValue(formData, "description") || undefined,
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Enter a valid category name.",
    };
  }

  const data = parsed.data as { id?: string; name: string; description?: string };
  if (!data.id) {
    return { success: false as const, message: "Select a category to edit." };
  }

  const existing = await prisma.assetCategory.findUnique({
    where: { id: data.id },
    select: { id: true, name: true, description: true, isActive: true },
  });

  if (!existing) {
    return { success: false as const, message: "That category no longer exists." };
  }

  const duplicate = await prisma.assetCategory.findFirst({
    where: {
      id: { not: existing.id },
      name: { equals: data.name, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (duplicate) {
    return { success: false as const, message: "Another category already uses that name." };
  }

  await prisma.$transaction(async tx => {
    await tx.assetCategory.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        description: data.description || null,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "ASSET_CATEGORY_UPDATED",
        module: "ASSET_INVENTORY",
        entityType: "ASSET_CATEGORY",
        entityId: existing.id,
        description: `Updated asset category ${existing.name} to ${data.name}.`,
        metadata: {
          changes: {
            name: { from: existing.name, to: data.name },
            description: {
              from: existing.description,
              to: data.description || null,
            },
          },
        },
      },
    });
  });

  refreshAssetViews();
  return { success: true as const, message: `Category ${data.name} was updated.` };
}

export async function setAssetCategoryActiveAction(formData: FormData) {
  const user = await requireAssetManagement();
  const id = getValue(formData, "id");
  const activeValue = getValue(formData, "isActive");
  const isActive = activeValue === "true";

  if (!id) {
    return { success: false as const, message: "Select a category." };
  }

  const category = await prisma.assetCategory.findUnique({
    where: { id },
    select: { id: true, name: true, isActive: true },
  });

  if (!category) {
    return { success: false as const, message: "That category no longer exists." };
  }

  if (category.isActive === isActive) {
    return {
      success: true as const,
      message: `${category.name} is already ${isActive ? "active" : "inactive"}.`,
    };
  }

  await prisma.$transaction(async tx => {
    await tx.assetCategory.update({
      where: { id },
      data: { isActive },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: isActive ? "ASSET_CATEGORY_ACTIVATED" : "ASSET_CATEGORY_DEACTIVATED",
        module: "ASSET_INVENTORY",
        entityType: "ASSET_CATEGORY",
        entityId: id,
        description: `${isActive ? "Activated" : "Deactivated"} asset category ${category.name}.`,
        metadata: { from: !isActive, to: isActive },
      },
    });
  });

  refreshAssetViews();
  return {
    success: true as const,
    message: `${category.name} was ${isActive ? "activated" : "deactivated"}. Existing assets keep their category.`,
  };
}

export async function createAssetAction(formData: FormData) {
  const user = await requireAssetManagement();

  const parsed = assetSchema.safeParse({
    assetTag: getValue(formData, "assetTag"),
    name: getValue(formData, "name"),
    categoryId: getValue(formData, "categoryId"),
    branch: getValue(formData, "branch"),
    departmentId: getValue(formData, "departmentId") || undefined,
    assignedToEmployeeId: getValue(formData, "assignedToEmployeeId") || undefined,
    brand: getValue(formData, "brand") || undefined,
    model: getValue(formData, "model") || undefined,
    serialNumber: getValue(formData, "serialNumber") || undefined,
    propertyNumber: getValue(formData, "propertyNumber") || undefined,
    purchaseDate: getValue(formData, "purchaseDate") || undefined,
    purchaseCost: getValue(formData, "purchaseCost") || undefined,
    warrantyExpiresAt: getValue(formData, "warrantyExpiresAt") || undefined,
    supplier: getValue(formData, "supplier") || undefined,
    location: getValue(formData, "location") || undefined,
    condition: getValue(formData, "condition"),
    status: getValue(formData, "status"),
    notes: getValue(formData, "notes") || undefined,
  });

  if (!parsed.success) return validationFailure(parsed.error);

  const data = parsed.data;

  const [category, custodian, department] = await Promise.all([
    prisma.assetCategory.findFirst({
      where: { id: data.categoryId, isActive: true },
      select: { id: true },
    }),
    data.assignedToEmployeeId
      ? prisma.employee.findFirst({
          where: { id: data.assignedToEmployeeId, isActive: true },
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            departmentId: true,
          },
        })
      : null,
    data.departmentId
      ? prisma.department.findFirst({
          where: { id: data.departmentId, isActive: true },
          select: { id: true, name: true },
        })
      : null,
  ]);

  if (!category) {
    return {
      success: false as const,
      code: "category",
      field: "Category",
      message:
        "The selected category does not exist or is inactive. Please choose another category.",
    };
  }

  if (data.assignedToEmployeeId && !custodian) {
    return {
      success: false as const,
      code: "custodian",
      field: "Employee Custodian",
      message:
        "The selected employee is inactive or unavailable. Please choose an active employee.",
    };
  }

  if (data.departmentId && !department) {
    return {
      success: false as const,
      code: "department",
      field: "Department",
      message: "The selected department is inactive or unavailable.",
    };
  }

  const [duplicateTag, duplicateSerial, duplicateProperty] = await Promise.all([
    findDuplicate("assetTag", data.assetTag),
    findDuplicate("serialNumber", data.serialNumber ?? ""),
    findDuplicate("propertyNumber", data.propertyNumber ?? ""),
  ]);

  if (duplicateTag) {
    return {
      success: false as const,
      code: "duplicate",
      field: "Asset Tag",
      message: `Asset tag "${data.assetTag}" is already registered. Please enter a different tag.`,
    };
  }
  if (duplicateSerial) {
    return {
      success: false as const,
      code: "duplicate",
      field: "Serial Number",
      message: `Serial number "${data.serialNumber}" is already registered.`,
    };
  }
  if (duplicateProperty) {
    return {
      success: false as const,
      code: "duplicate",
      field: "Property Number",
      message: `Property number "${data.propertyNumber}" is already in use.`,
    };
  }

  try {
    await prisma.$transaction(async tx => {
      const asset = await tx.asset.create({
        data: {
          assetTag: data.assetTag,
          name: data.name,
          categoryId: data.categoryId,
          branch: data.branch,
          departmentId: custodian?.departmentId ?? department?.id ?? null,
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
          location: data.location || null,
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

        await tx.assetAssignment.create({ data: assignmentData });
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
            departmentId: asset.departmentId,
            custodianEmployeeId: custodian?.id ?? null,
          },
        },
      });
    });

    refreshAssetViews();
    return {
      success: true as const,
      code: "created",
      message: "Asset successfully registered.",
    };
  } catch (error) {
    console.error("ASSET_REGISTRATION_FAILURE", error);
    const duplicate = duplicateMessage(error);
    const dbError = error as DbError;

    if (duplicate) {
      return {
        success: false as const,
        code: "duplicate",
        field: duplicate.field,
        message: duplicate.message,
      };
    }
    if (dbError.code === "P2003") {
      return {
        success: false as const,
        code: "relationship",
        field: "Category or Employee",
        message:
          "A selected category or employee reference is invalid. Please review these selections.",
      };
    }
    return {
      success: false as const,
      code: "database",
      field: "Database",
      message:
        "The database could not save this asset. Your form details have been retained. Please try again or contact the system administrator.",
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
    departmentId: getValue(formData, "departmentId") || undefined,
    brand: getValue(formData, "brand") || undefined,
    model: getValue(formData, "model") || undefined,
    serialNumber: getValue(formData, "serialNumber") || undefined,
    propertyNumber: getValue(formData, "propertyNumber") || undefined,
    purchaseDate: getValue(formData, "purchaseDate") || undefined,
    purchaseCost: getValue(formData, "purchaseCost") || undefined,
    warrantyExpiresAt: getValue(formData, "warrantyExpiresAt") || undefined,
    supplier: getValue(formData, "supplier") || undefined,
    location: getValue(formData, "location") || undefined,
    condition: getValue(formData, "condition"),
    notes: getValue(formData, "notes") || undefined,
  });

  if (!parsed.success) return validationFailure(parsed.error);
  const data = parsed.data;

  const existing = await prisma.asset.findUnique({
    where: { id: data.assetId },
    select: {
      id: true,
      assetTag: true,
      name: true,
      categoryId: true,
      branch: true,
      departmentId: true,
      brand: true,
      model: true,
      serialNumber: true,
      propertyNumber: true,
      purchaseDate: true,
      purchaseCost: true,
      warrantyExpiresAt: true,
      supplier: true,
      location: true,
      condition: true,
      notes: true,
      archivedAt: true,
    },
  });

  if (!existing) {
    return {
      success: false as const,
      message: "This asset no longer exists. Refresh the inventory.",
      field: "Asset Record",
    };
  }
  if (existing.archivedAt) {
    return {
      success: false as const,
      message: "Restore this archived asset before editing its details.",
      field: "Asset Record",
    };
  }

  const [category, department, duplicateSerial, duplicateProperty] =
    await Promise.all([
      prisma.assetCategory.findUnique({
        where: { id: data.categoryId },
        select: { id: true, isActive: true },
      }),
      data.departmentId
        ? prisma.department.findFirst({
            where: { id: data.departmentId, isActive: true },
            select: { id: true },
          })
        : null,
      findDuplicate("serialNumber", data.serialNumber ?? "", existing.id),
      findDuplicate("propertyNumber", data.propertyNumber ?? "", existing.id),
    ]);

  if (!category || (!category.isActive && category.id !== existing.categoryId)) {
    return {
      success: false as const,
      message: "The selected category is unavailable. Choose another category.",
      field: "Category",
    };
  }
  if (data.departmentId && !department) {
    return {
      success: false as const,
      message: "The selected department is inactive or unavailable.",
      field: "Department",
    };
  }
  if (duplicateSerial) {
    return {
      success: false as const,
      message: `Serial number "${data.serialNumber}" is already registered.`,
      field: "Serial Number",
    };
  }
  if (duplicateProperty) {
    return {
      success: false as const,
      message: `Property number "${data.propertyNumber}" is already in use.`,
      field: "Property Number",
    };
  }

  const purchaseDate = data.purchaseDate
    ? new Date(`${data.purchaseDate}T00:00:00.000Z`)
    : null;
  const warrantyExpiresAt = data.warrantyExpiresAt
    ? new Date(`${data.warrantyExpiresAt}T00:00:00.000Z`)
    : null;
  const purchaseCost = data.purchaseCost || null;

  const next = {
    name: data.name,
    categoryId: data.categoryId,
    branch: data.branch,
    departmentId: department?.id ?? null,
    brand: data.brand || null,
    model: data.model || null,
    serialNumber: data.serialNumber || null,
    propertyNumber: data.propertyNumber || null,
    purchaseDate,
    purchaseCost,
    warrantyExpiresAt,
    supplier: data.supplier || null,
    location: data.location || null,
    condition: data.condition,
    notes: data.notes || null,
  };

  const comparison: Array<[string, unknown, unknown]> = [
    ["name", existing.name, next.name],
    ["categoryId", existing.categoryId, next.categoryId],
    ["branch", existing.branch, next.branch],
    ["departmentId", existing.departmentId, next.departmentId],
    ["brand", existing.brand, next.brand],
    ["model", existing.model, next.model],
    ["serialNumber", existing.serialNumber, next.serialNumber],
    ["propertyNumber", existing.propertyNumber, next.propertyNumber],
    [
      "purchaseDate",
      existing.purchaseDate?.toISOString().slice(0, 10) ?? null,
      data.purchaseDate || null,
    ],
    [
      "purchaseCost",
      existing.purchaseCost?.toString() ?? null,
      purchaseCost,
    ],
    [
      "warrantyExpiresAt",
      existing.warrantyExpiresAt?.toISOString().slice(0, 10) ?? null,
      data.warrantyExpiresAt || null,
    ],
    ["supplier", existing.supplier, next.supplier],
    ["location", existing.location, next.location],
    ["condition", existing.condition, next.condition],
    ["notes", existing.notes, next.notes],
  ];
  const safeValue = (value: unknown) =>
    value === null || value === undefined ? null : String(value);
  const changes: Record<string, { from: string | null; to: string | null }> =
    Object.fromEntries(
      comparison
        .filter(([, before, after]) => String(before ?? "") !== String(after ?? ""))
        .map(([field, before, after]) => [
          field,
          { from: safeValue(before), to: safeValue(after) },
        ])
    );

  try {
    await prisma.$transaction(async tx => {
      await tx.asset.update({
        where: { id: existing.id },
        data: next,
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_UPDATED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET",
          entityId: existing.id,
          description: `Updated ${Object.keys(changes).length} field${
            Object.keys(changes).length === 1 ? "" : "s"
          } on asset ${existing.assetTag}.`,
          metadata: {
            assetTag: existing.assetTag,
            changes,
          },
        },
      });
    });

    refreshAssetViews();
    return {
      success: true as const,
      message:
        Object.keys(changes).length > 0
          ? "Asset details successfully updated."
          : "No asset details changed.",
    };
  } catch (error) {
    console.error("ASSET_UPDATE_FAILURE", error);
    const duplicate = duplicateMessage(error);
    return {
      success: false as const,
      message:
        duplicate?.message ??
        "The asset could not be updated. Your changes have not been confirmed. Please review and try again.",
      field: duplicate?.field ?? "Database",
    };
  }
}

export async function getAssetInventoryPageData(
  searchParams: Record<string, string | string[] | undefined>
): Promise<{
  data: AssetInventoryPage;
  canManage: boolean;
  user: {
    id: string;
    fullName: string;
    systemRole: string;
    assetRole: string | null;
    helpdeskRole: string | null;
  };
}> {
  const user = await requireAssetAccess();
  const canManage = canManageAssets(user);
  const filters = parseAssetInventoryFilters(searchParams);
  const employeeId = canManage ? null : await getViewerEmployeeId(user.id);
  const data = await queryAssetInventory(
    filters,
    canManage ? undefined : { employeeId },
    20
  );

  return {
    data,
    canManage,
    user: {
      id: user.id,
      fullName: user.fullName,
      systemRole: user.systemRole,
      assetRole: user.assetRole,
      helpdeskRole: user.helpdeskRole,
    },
  };
}

export async function getAssetInventoryDashboardData(
  filters?: Partial<AssetInventoryFilters>
) {
  await requireAssetManagement();
  return queryAssetInventory(filters ?? DEFAULT_ASSET_FILTERS, undefined, 15);
}

export async function getAssetDetailAction(assetId: string) {
  const user = await requireAssetAccess();
  const canManage = canManageAssets(user);
  const employeeId = canManage ? null : await getViewerEmployeeId(user.id);

  if (!assetId) return null;

  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      ...(canManage
        ? {}
        : {
            archivedAt: null,
            assignments: {
              some: {
                status: "ACTIVE" as const,
                assignedToEmployeeId: employeeId ?? "__no_employee_link__",
              },
            },
          }),
    },
    include: {
      category: { select: { id: true, name: true, isActive: true } },
      department: { select: { id: true, name: true, code: true } },
      createdBy: { select: { fullName: true } },
      assignments: {
        orderBy: { assignedAt: "desc" },
        include: {
          assignedToEmployee: {
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              isActive: true,
              department: { select: { name: true } },
            },
          },
          assignedTo: { select: { fullName: true } },
          assignedBy: { select: { fullName: true } },
        },
      },
      transfers: {
        orderBy: { transferredAt: "desc" },
        include: {
          fromDepartment: { select: { name: true } },
          toDepartment: { select: { name: true } },
          fromEmployee: { select: { fullName: true } },
          toEmployee: { select: { fullName: true } },
          fromUser: { select: { fullName: true } },
          toUser: { select: { fullName: true } },
          transferredBy: { select: { fullName: true } },
        },
      },
      maintenances: {
        orderBy: { createdAt: "desc" },
        include: { technician: { select: { fullName: true } } },
      },
    },
  });

  if (!asset) return null;

  const relatedIds = [
    ...asset.assignments.map(assignment => assignment.id),
    ...asset.transfers.map(transfer => transfer.id),
    ...asset.maintenances.map(maintenance => maintenance.id),
  ];
  const auditLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { entityType: "ASSET", entityId: asset.id },
        ...(relatedIds.length
          ? [{ entityId: { in: relatedIds } }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { actor: { select: { fullName: true } } },
  });

  const maintenanceCost = asset.maintenances.reduce(
    (sum, record) => sum + Number(record.cost ?? 0),
    0
  );
  const purchaseCost = asset.purchaseCost ? Number(asset.purchaseCost) : null;
  const valuation = estimateAssetValuation({
    purchaseCost,
    purchaseDate: asset.purchaseDate?.toISOString() ?? null,
    maintenanceCost,
  });
  const now = Date.now();
  const warrantyTime = asset.warrantyExpiresAt?.getTime() ?? null;
  const warrantyState =
    warrantyTime === null
      ? "NONE"
      : warrantyTime < now
        ? "EXPIRED"
        : warrantyTime <= now + 90 * 24 * 60 * 60 * 1000
          ? "EXPIRING"
          : "ACTIVE";

  return {
    canManage,
    asset: {
      id: asset.id,
      assetTag: asset.assetTag,
      name: asset.name,
      categoryId: asset.categoryId,
      categoryName: asset.category.name,
      categoryActive: asset.category.isActive,
      brand: asset.brand,
      model: asset.model,
      serialNumber: asset.serialNumber,
      propertyNumber: asset.propertyNumber,
      branch: asset.branch,
      location: asset.location,
      departmentId: asset.departmentId,
      departmentName: asset.department?.name ?? null,
      departmentCode: asset.department?.code ?? null,
      condition: asset.condition,
      status: asset.status,
      notes: asset.notes,
      purchaseDate: asset.purchaseDate?.toISOString() ?? null,
      purchaseCost: asset.purchaseCost?.toString() ?? null,
      warrantyExpiresAt: asset.warrantyExpiresAt?.toISOString() ?? null,
      warrantyState,
      supplier: asset.supplier,
      archivedAt: asset.archivedAt?.toISOString() ?? null,
      createdAt: asset.createdAt.toISOString(),
      updatedAt: asset.updatedAt.toISOString(),
      createdByName: asset.createdBy?.fullName ?? null,
      custodian: (() => {
        const active = asset.assignments.find(
          assignment => assignment.status === "ACTIVE"
        );
        if (!active) return null;
        return {
          assignmentId: active.id,
          name:
            active.assignedToEmployee?.fullName ??
            active.assignedTo?.fullName ??
            "Legacy account custodian",
          employeeId: active.assignedToEmployee?.employeeId ?? null,
          employeeActive: active.assignedToEmployee?.isActive ?? null,
          departmentName:
            active.assignedToEmployee?.department?.name ?? null,
          assignedAt: active.assignedAt.toISOString(),
          notes: active.notes,
        };
      })(),
    },
    valuation,
    maintenanceCost,
    assignments: asset.assignments.map(assignment => ({
      id: assignment.id,
      status: assignment.status,
      custodianName:
        assignment.assignedToEmployee?.fullName ??
        assignment.assignedTo?.fullName ??
        "Legacy account custodian",
      employeeId: assignment.assignedToEmployee?.employeeId ?? null,
      isActive: assignment.assignedToEmployee?.isActive ?? null,
      departmentName: assignment.assignedToEmployee?.department?.name ?? null,
      assignedByName: assignment.assignedBy?.fullName ?? null,
      assignedAt: assignment.assignedAt.toISOString(),
      returnedAt: assignment.returnedAt?.toISOString() ?? null,
      notes: assignment.notes,
    })),
    transfers: asset.transfers.map(transfer => ({
      id: transfer.id,
      fromName:
        transfer.fromEmployee?.fullName ??
        transfer.fromUser?.fullName ??
        "Unassigned",
      toName:
        transfer.toEmployee?.fullName ??
        transfer.toUser?.fullName ??
        "Unassigned",
      fromDepartment: transfer.fromDepartment?.name ?? null,
      toDepartment: transfer.toDepartment?.name ?? null,
      reason: transfer.reason,
      transferredByName: transfer.transferredBy?.fullName ?? null,
      createdAt: transfer.transferredAt.toISOString(),
    })),
    maintenance: asset.maintenances.map(record => ({
      id: record.id,
      type: record.type,
      status: record.status,
      description: record.description,
      technicianName: record.technician?.fullName ?? null,
      scheduledAt: record.scheduledAt?.toISOString() ?? null,
      startedAt: record.startedAt?.toISOString() ?? null,
      completedAt: record.completedAt?.toISOString() ?? null,
      cost: record.cost?.toString() ?? null,
      notes: record.notes,
      createdAt: record.createdAt.toISOString(),
    })),
    activity: auditLogs.map(log => ({
      id: log.id,
      action: log.action,
      module: log.module,
      description: log.description,
      actorName: log.actor?.fullName ?? "System",
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

/** Legacy form action kept for direct server-rendered category forms. */
export async function createAssetCategoryAndReturnAction(formData: FormData) {
  const result = await createAssetCategoryAction(formData);
  redirect(
    result.success
      ? "/assets?success=category-created"
      : "/assets?error=category-exists"
  );
}
