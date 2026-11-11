"use server";

import "server-only";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import type { AssetStatus } from "../../generated/prisma/enums";
import { requireAssetManagement } from "./auth";
import {
  ASSET_BRANCHES,
  ASSET_LIFECYCLE_STATUSES,
  prettyAssetValue,
} from "./asset-constants";

function textValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function refreshAssetViews() {
  revalidatePath("/assets");
  revalidatePath("/");
  revalidatePath("/assignments");
}

const lifecycleSchema = z.object({
  assetId: z.string().min(1),
  status: z.enum(ASSET_LIFECYCLE_STATUSES, { message: "Select a lifecycle status." }),
  reason: z.string().trim().min(3, "Enter a reason of at least 3 characters.").max(500),
});

export async function updateAssetLifecycleAction(formData: FormData) {
  const user = await requireAssetManagement();
  const parsed = lifecycleSchema.safeParse({
    assetId: textValue(formData, "assetId"),
    status: textValue(formData, "status"),
    reason: textValue(formData, "reason"),
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Check the lifecycle details.",
    };
  }

  const { assetId, status, reason } = parsed.data;
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    select: {
      id: true,
      assetTag: true,
      status: true,
      archivedAt: true,
      assignments: {
        where: { status: "ACTIVE" },
        select: { id: true },
        take: 1,
      },
      maintenances: {
        where: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!asset) {
    return { success: false as const, message: "That asset no longer exists." };
  }
  if (asset.archivedAt) {
    return {
      success: false as const,
      message: "Restore this archived asset before changing its status.",
    };
  }
  if (asset.assignments.length > 0) {
    return {
      success: false as const,
      message:
        "This asset has an active custodian. Return or transfer it from Assignments before changing its lifecycle status.",
    };
  }
  if (asset.maintenances.length > 0) {
    return {
      success: false as const,
      message:
        "This asset has scheduled or in-progress maintenance. Finish or cancel it before changing its lifecycle status.",
    };
  }
  if (asset.status === status) {
    return {
      success: true as const,
      message: `${asset.assetTag} is already ${prettyAssetValue(status)}.`,
    };
  }

  await prisma.$transaction(async tx => {
    await tx.asset.update({
      where: { id: asset.id },
      data: { status },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "ASSET_STATUS_CHANGED",
        module: "ASSET_INVENTORY",
        entityType: "ASSET",
        entityId: asset.id,
        description: `Changed ${asset.assetTag} from ${prettyAssetValue(
          asset.status
        )} to ${prettyAssetValue(status)}.`,
        metadata: {
          assetTag: asset.assetTag,
          from: asset.status,
          to: status,
          reason,
        },
      },
    });
  });

  refreshAssetViews();
  return {
    success: true as const,
    message: `${asset.assetTag} is now ${prettyAssetValue(status)}.`,
  };
}

const archiveSchema = z.object({
  assetId: z.string().min(1),
  reason: z.string().trim().min(3, "Enter a reason of at least 3 characters.").max(500),
});

export async function archiveAssetAction(formData: FormData) {
  const user = await requireAssetManagement();
  const parsed = archiveSchema.safeParse({
    assetId: textValue(formData, "assetId"),
    reason: textValue(formData, "reason"),
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Enter an archive reason.",
    };
  }

  const asset = await prisma.asset.findUnique({
    where: { id: parsed.data.assetId },
    select: {
      id: true,
      assetTag: true,
      archivedAt: true,
      assignments: {
        where: { status: "ACTIVE" },
        select: { id: true },
        take: 1,
      },
      maintenances: {
        where: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!asset) {
    return { success: false as const, message: "That asset no longer exists." };
  }
  if (asset.archivedAt) {
    return { success: false as const, message: "This asset is already archived." };
  }
  if (asset.assignments.length > 0) {
    return {
      success: false as const,
      message: "Return or transfer this asset before archiving it.",
    };
  }
  if (asset.maintenances.length > 0) {
    return {
      success: false as const,
      message: "Finish or cancel active maintenance before archiving this asset.",
    };
  }

  await prisma.$transaction(async tx => {
    await tx.asset.update({
      where: { id: asset.id },
      data: { archivedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "ASSET_ARCHIVED",
        module: "ASSET_INVENTORY",
        entityType: "ASSET",
        entityId: asset.id,
        description: `Archived asset ${asset.assetTag}.`,
        metadata: { assetTag: asset.assetTag, reason: parsed.data.reason },
      },
    });
  });

  refreshAssetViews();
  return {
    success: true as const,
    message: `${asset.assetTag} was archived and removed from active inventory.`,
  };
}

export async function restoreAssetAction(formData: FormData) {
  const user = await requireAssetManagement();
  const assetId = textValue(formData, "assetId");
  const reason = textValue(formData, "reason") || "Restored from archive.";

  if (!assetId) {
    return { success: false as const, message: "Select an asset to restore." };
  }

  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    select: { id: true, assetTag: true, archivedAt: true },
  });

  if (!asset) {
    return { success: false as const, message: "That asset no longer exists." };
  }
  if (!asset.archivedAt) {
    return { success: false as const, message: "This asset is not archived." };
  }

  await prisma.$transaction(async tx => {
    await tx.asset.update({
      where: { id: asset.id },
      data: { archivedAt: null },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "ASSET_RESTORED",
        module: "ASSET_INVENTORY",
        entityType: "ASSET",
        entityId: asset.id,
        description: `Restored archived asset ${asset.assetTag}.`,
        metadata: { assetTag: asset.assetTag, reason },
      },
    });
  });

  refreshAssetViews();
  return {
    success: true as const,
    message: `${asset.assetTag} was restored to active inventory.`,
  };
}

const bulkSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(100),
  action: z.enum(["ARCHIVE", "STATUS", "CATEGORY", "DEPARTMENT", "BRANCH"]),
  value: z.string().max(100).optional(),
});

export type BulkAssetResult = {
  success: boolean;
  message: string;
  updated: number;
  skipped: number;
  failures: Array<{ assetTag: string; message: string }>;
};

export async function bulkUpdateAssetsAction(input: unknown): Promise<BulkAssetResult> {
  const user = await requireAssetManagement();
  const parsed = bulkSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Check the bulk action.",
      updated: 0,
      skipped: 0,
      failures: [],
    };
  }

  const { ids, action } = parsed.data;
  const value = parsed.data.value?.trim() ?? "";

  if (action !== "ARCHIVE" && !value && action !== "DEPARTMENT") {
    return {
      success: false,
      message: "Select a value for the bulk action.",
      updated: 0,
      skipped: 0,
      failures: [],
    };
  }

  let categoryId: string | null = null;
  let departmentId: string | null = null;
  if (action === "CATEGORY") {
    const category = await prisma.assetCategory.findFirst({
      where: { id: value, isActive: true },
      select: { id: true },
    });
    if (!category) {
      return {
        success: false,
        message: "Select an active category.",
        updated: 0,
        skipped: 0,
        failures: [],
      };
    }
    categoryId = category.id;
  }
  if (action === "DEPARTMENT" && value) {
    const department = await prisma.department.findFirst({
      where: { id: value, isActive: true },
      select: { id: true },
    });
    if (!department) {
      return {
        success: false,
        message: "Select an active department.",
        updated: 0,
        skipped: 0,
        failures: [],
      };
    }
    departmentId = department.id;
  }
  if (action === "BRANCH" && !(ASSET_BRANCHES as readonly string[]).includes(value)) {
    return {
      success: false,
      message: "Select a valid branch.",
      updated: 0,
      skipped: 0,
      failures: [],
    };
  }
  if (
    action === "STATUS" &&
    !(ASSET_LIFECYCLE_STATUSES as readonly string[]).includes(value)
  ) {
    return {
      success: false,
      message: "Select a valid lifecycle status.",
      updated: 0,
      skipped: 0,
      failures: [],
    };
  }

  const assets = await prisma.asset.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      assetTag: true,
      status: true,
      archivedAt: true,
      categoryId: true,
      departmentId: true,
      branch: true,
      assignments: {
        where: { status: "ACTIVE" },
        select: { id: true },
        take: 1,
      },
      maintenances: {
        where: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
        select: { id: true },
        take: 1,
      },
    },
  });

  const found = new Set(assets.map(asset => asset.id));
  const failures: Array<{ assetTag: string; message: string }> = ids
    .filter(id => !found.has(id))
    .map(id => ({ assetTag: id, message: "Asset no longer exists." }));

  let updated = 0;
  let skipped = 0;

  await prisma.$transaction(async tx => {
    for (const asset of assets) {
      if (action === "ARCHIVE") {
        if (asset.archivedAt) {
          skipped += 1;
          failures.push({ assetTag: asset.assetTag, message: "Already archived." });
          continue;
        }
        if (asset.assignments.length > 0) {
          skipped += 1;
          failures.push({
            assetTag: asset.assetTag,
            message: "Has an active custodian.",
          });
          continue;
        }
        if (asset.maintenances.length > 0) {
          skipped += 1;
          failures.push({
            assetTag: asset.assetTag,
            message: "Has active maintenance.",
          });
          continue;
        }

        await tx.asset.update({
          where: { id: asset.id },
          data: { archivedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: "ASSET_ARCHIVED",
            module: "ASSET_INVENTORY",
            entityType: "ASSET",
            entityId: asset.id,
            description: `Archived asset ${asset.assetTag} through a bulk action.`,
            metadata: { assetTag: asset.assetTag, bulk: true },
          },
        });
        updated += 1;
        continue;
      }

      if (asset.archivedAt) {
        skipped += 1;
        failures.push({ assetTag: asset.assetTag, message: "Archived asset." });
        continue;
      }

      if (action === "STATUS") {
        if (asset.assignments.length > 0) {
          skipped += 1;
          failures.push({
            assetTag: asset.assetTag,
            message: "Has an active custodian.",
          });
          continue;
        }
        if (asset.maintenances.length > 0) {
          skipped += 1;
          failures.push({
            assetTag: asset.assetTag,
            message: "Has active maintenance.",
          });
          continue;
        }
        if (asset.status === value) {
          skipped += 1;
          continue;
        }

        await tx.asset.update({ where: { id: asset.id }, data: { status: value as AssetStatus } });
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: "ASSET_STATUS_CHANGED",
            module: "ASSET_INVENTORY",
            entityType: "ASSET",
            entityId: asset.id,
            description: `Changed ${asset.assetTag} from ${prettyAssetValue(
              asset.status
            )} to ${prettyAssetValue(value)} through a bulk action.`,
            metadata: {
              assetTag: asset.assetTag,
              from: asset.status,
              to: value,
              bulk: true,
            },
          },
        });
        updated += 1;
        continue;
      }

      if (action === "CATEGORY") {
        await tx.asset.update({
          where: { id: asset.id },
          data: { categoryId: categoryId as string },
        });
      } else if (action === "DEPARTMENT") {
        await tx.asset.update({
          where: { id: asset.id },
          data: { departmentId: departmentId },
        });
      } else {
        await tx.asset.update({
          where: { id: asset.id },
          data: { branch: value },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_BULK_UPDATED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET",
          entityId: asset.id,
          description: `Bulk-updated ${asset.assetTag}.`,
          metadata: { assetTag: asset.assetTag, action, value },
        },
      });
      updated += 1;
    }
  });

  refreshAssetViews();

  const label =
    action === "ARCHIVE"
      ? "archived"
      : action === "STATUS"
        ? "status-updated"
        : "updated";
  return {
    success: updated > 0,
    message:
      updated > 0
        ? `${updated} asset${updated === 1 ? "" : "s"} ${label}.${
            skipped ? ` ${skipped} skipped.` : ""
          }`
        : `No assets changed. ${skipped} skipped.`,
    updated,
    skipped,
    failures: failures.slice(0, 12),
  };
}
