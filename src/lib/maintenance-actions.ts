"use server";

import "server-only";

import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { requireAssetManagement } from "./auth";

function getValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const costField = z
  .string()
  .trim()
  .refine(
    value => !value || /^\d{1,10}(\.\d{1,2})?$/.test(value),
    "Enter a valid amount with up to two decimal places."
  );

const scheduleSchema = z.object({
  assetId: z.string().min(1, "Choose the asset that needs maintenance."),
  type: z.enum(["PREVENTIVE", "CORRECTIVE"]),
  technicianId: z.string().optional(),
  scheduledAt: z
    .string()
    .min(1, "Choose when the maintenance should happen.")
    .refine(
      value => !Number.isNaN(Date.parse(value)),
      "Enter a valid maintenance date and time."
    ),
  description: z
    .string()
    .trim()
    .min(3, "Describe the maintenance work to be done.")
    .max(2000, "The description is too long."),
  cost: costField.optional(),
  notes: z.string().trim().max(2000, "Notes are too long.").optional(),
});

const startSchema = z.object({
  maintenanceId: z.string().min(1),
});

const completeSchema = z.object({
  maintenanceId: z.string().min(1),
  notes: z
    .string()
    .trim()
    .min(3, "Add a short note about the work performed.")
    .max(2000, "The work notes are too long."),
  cost: costField.optional(),
});

const cancelSchema = z.object({
  maintenanceId: z.string().min(1),
  reason: z.string().trim().max(1000, "The cancellation reason is too long.").optional(),
});

type ActionResult =
  | { success: true; message: string }
  | { success: false; message: string; field?: string };

function validationFailure(error: z.ZodError): ActionResult {
  const issue = error.issues[0];
  return {
    success: false,
    field: issue?.path.join("."),
    message: issue?.message ?? "Please check the maintenance details.",
  };
}

async function restoreAssetAfterMaintenance(
  tx: Prisma.TransactionClient,
  assetId: string
) {
  const asset = await tx.asset.findUnique({
    where: { id: assetId },
    select: { status: true },
  });

  if (!asset || asset.status !== "UNDER_MAINTENANCE") return;

  const [otherInProgress, activeAssignments] = await Promise.all([
    tx.maintenance.count({
      where: { assetId, status: "IN_PROGRESS" },
    }),
    tx.assetAssignment.count({
      where: { assetId, status: "ACTIVE" },
    }),
  ]);

  if (otherInProgress > 0) return;

  await tx.asset.update({
    where: { id: assetId },
    data: { status: activeAssignments > 0 ? "ASSIGNED" : "AVAILABLE" },
  });
}

/** Load serializable maintenance data for the embedded administrator dashboard. */
export async function getMaintenanceDashboardData() {
  await requireAssetManagement();

  const [
    records,
    assets,
    technicians,
    scheduled,
    inProgress,
    completed,
    cancelled,
    costAggregate,
  ] = await Promise.all([
    prisma.maintenance.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 400,
      include: {
        asset: {
          select: {
            id: true,
            assetTag: true,
            name: true,
            status: true,
            branch: true,
            archivedAt: true,
            category: { select: { name: true } },
          },
        },
        technician: {
          select: { id: true, fullName: true },
        },
      },
    }),
    prisma.asset.findMany({
      where: {
        archivedAt: null,
        status: { notIn: ["RETIRED", "DISPOSED"] },
      },
      orderBy: [{ name: "asc" }, { assetTag: "asc" }],
      select: {
        id: true,
        assetTag: true,
        name: true,
        status: true,
        branch: true,
        category: { select: { name: true } },
      },
    }),
    prisma.user.findMany({
      where: {
        accountStatus: "APPROVED",
        OR: [
          { helpdeskRole: { not: null } },
          { assetRole: { in: ["ASSET_MANAGER", "ADMINISTRATOR"] } },
          { systemRole: "SUPER_ADMIN" },
        ],
      },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        helpdeskRole: true,
        assetRole: true,
        systemRole: true,
      },
    }),
    prisma.maintenance.count({ where: { status: "SCHEDULED" } }),
    prisma.maintenance.count({ where: { status: "IN_PROGRESS" } }),
    prisma.maintenance.count({ where: { status: "COMPLETED" } }),
    prisma.maintenance.count({ where: { status: "CANCELLED" } }),
    prisma.maintenance.aggregate({
      where: { status: "COMPLETED" },
      _sum: { cost: true },
    }),
  ]);

  const now = Date.now();

  return {
    stats: {
      scheduled,
      inProgress,
      completed,
      cancelled,
      total: scheduled + inProgress + completed + cancelled,
      completedCost: costAggregate._sum.cost
        ? costAggregate._sum.cost.toString()
        : "0",
      overdue: records.filter(
        record =>
          record.status === "SCHEDULED" &&
          record.scheduledAt !== null &&
          record.scheduledAt.getTime() < now
      ).length,
    },
    assets: assets.map(asset => ({
      id: asset.id,
      assetTag: asset.assetTag,
      name: asset.name,
      status: asset.status,
      branch: asset.branch,
      categoryName: asset.category.name,
    })),
    technicians: technicians.map(technician => ({
      id: technician.id,
      fullName: technician.fullName,
      role:
        technician.helpdeskRole ??
        technician.assetRole ??
        (technician.systemRole === "SUPER_ADMIN" ? "ADMINISTRATOR" : null),
    })),
    records: records.map(record => ({
      id: record.id,
      type: record.type,
      status: record.status,
      description: record.description,
      notes: record.notes,
      cost: record.cost ? record.cost.toString() : null,
      scheduledAt: record.scheduledAt?.toISOString() ?? null,
      startedAt: record.startedAt?.toISOString() ?? null,
      completedAt: record.completedAt?.toISOString() ?? null,
      createdAt: record.createdAt.toISOString(),
      asset: {
        id: record.asset.id,
        assetTag: record.asset.assetTag,
        name: record.asset.name,
        status: record.asset.status,
        branch: record.asset.branch,
        archived: record.asset.archivedAt !== null,
        categoryName: record.asset.category.name,
      },
      technician: record.technician
        ? { id: record.technician.id, fullName: record.technician.fullName }
        : null,
    })),
  };
}

export async function scheduleMaintenanceAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();

  const parsed = scheduleSchema.safeParse({
    assetId: getValue(formData, "assetId"),
    type: getValue(formData, "type"),
    technicianId: getValue(formData, "technicianId") || undefined,
    scheduledAt: getValue(formData, "scheduledAt"),
    description: getValue(formData, "description"),
    cost: getValue(formData, "cost") || undefined,
    notes: getValue(formData, "notes") || undefined,
  });

  if (!parsed.success) return validationFailure(parsed.error);

  const data = parsed.data;

  try {
    const asset = await prisma.asset.findFirst({
      where: { id: data.assetId, archivedAt: null },
      select: {
        id: true,
        assetTag: true,
        name: true,
        status: true,
      },
    });

    if (!asset) {
      return {
        success: false,
        field: "assetId",
        message: "The selected asset was not found. Refresh and choose another asset.",
      };
    }

    if (asset.status === "RETIRED" || asset.status === "DISPOSED") {
      return {
        success: false,
        field: "assetId",
        message: "Retired or disposed assets cannot be scheduled for maintenance.",
      };
    }

    const activeMaintenance = await prisma.maintenance.findFirst({
      where: {
        assetId: asset.id,
        status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      },
      select: { id: true, status: true },
    });

    if (activeMaintenance) {
      return {
        success: false,
        field: "assetId",
        message:
          activeMaintenance.status === "IN_PROGRESS"
            ? "This asset already has maintenance in progress. Complete or cancel it first."
            : "This asset already has a scheduled maintenance. Complete, start, or cancel it first.",
      };
    }

    let technicianName: string | null = null;

    if (data.technicianId) {
      const technician = await prisma.user.findFirst({
        where: {
          id: data.technicianId,
          accountStatus: "APPROVED",
        },
        select: { id: true, fullName: true },
      });

      if (!technician) {
        return {
          success: false,
          field: "technicianId",
          message: "The selected technician is inactive or unavailable.",
        };
      }

      technicianName = technician.fullName;
    }

    const scheduledAt = new Date(data.scheduledAt);

    await prisma.$transaction(async tx => {
      const maintenance = await tx.maintenance.create({
        data: {
          assetId: asset.id,
          technicianId: data.technicianId || null,
          type: data.type,
          status: "SCHEDULED",
          description: data.description,
          scheduledAt,
          cost: data.cost || null,
          notes: data.notes || null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "MAINTENANCE_SCHEDULED",
          module: "MAINTENANCE",
          entityType: "MAINTENANCE",
          entityId: maintenance.id,
          description: `Scheduled ${data.type.toLowerCase()} maintenance for ${asset.assetTag}${
            technicianName ? ` with ${technicianName}` : ""
          }.`,
          metadata: {
            assetId: asset.id,
            assetTag: asset.assetTag,
            type: data.type,
            technicianId: data.technicianId ?? null,
            scheduledAt: scheduledAt.toISOString(),
          },
        },
      });
    });

    revalidatePath("/");
    revalidatePath("/assets");

    return {
      success: true,
      message: `Maintenance scheduled for ${asset.assetTag}.`,
    };
  } catch (error) {
    console.error("MAINTENANCE_SCHEDULE_FAILURE", error);
    return {
      success: false,
      message: "The maintenance schedule could not be saved. Please try again.",
    };
  }
}

export async function startMaintenanceAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();

  const parsed = startSchema.safeParse({
    maintenanceId: getValue(formData, "maintenanceId"),
  });

  if (!parsed.success) return validationFailure(parsed.error);

  try {
    const record = await prisma.maintenance.findUnique({
      where: { id: parsed.data.maintenanceId },
      select: {
        id: true,
        status: true,
        assetId: true,
        asset: {
          select: {
            assetTag: true,
            status: true,
            archivedAt: true,
          },
        },
      },
    });

    if (!record) {
      return { success: false, message: "This maintenance record no longer exists." };
    }

    if (record.status !== "SCHEDULED") {
      return {
        success: false,
        message: "Only scheduled maintenance can be started.",
      };
    }

    if (record.asset.archivedAt) {
      return {
        success: false,
        message: "This asset has been archived and cannot be maintained.",
      };
    }

    if (
      record.asset.status === "RETIRED" ||
      record.asset.status === "DISPOSED"
    ) {
      return {
        success: false,
        message: "Retired or disposed assets cannot be put under maintenance.",
      };
    }

    const anotherInProgress = await prisma.maintenance.findFirst({
      where: {
        assetId: record.assetId,
        status: "IN_PROGRESS",
        id: { not: record.id },
      },
      select: { id: true },
    });

    if (anotherInProgress) {
      return {
        success: false,
        message: "This asset already has another maintenance in progress.",
      };
    }

    await prisma.$transaction(async tx => {
      await tx.maintenance.update({
        where: { id: record.id },
        data: { status: "IN_PROGRESS", startedAt: new Date() },
      });

      await tx.asset.update({
        where: { id: record.assetId },
        data: { status: "UNDER_MAINTENANCE" },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "MAINTENANCE_STARTED",
          module: "MAINTENANCE",
          entityType: "MAINTENANCE",
          entityId: record.id,
          description: `Started maintenance for ${record.asset.assetTag}.`,
          metadata: {
            assetId: record.assetId,
            assetTag: record.asset.assetTag,
            previousAssetStatus: record.asset.status,
          },
        },
      });
    });

    revalidatePath("/");
    revalidatePath("/assets");

    return {
      success: true,
      message: `Maintenance started for ${record.asset.assetTag}.`,
    };
  } catch (error) {
    console.error("MAINTENANCE_START_FAILURE", error);
    return {
      success: false,
      message: "The maintenance could not be started. Please try again.",
    };
  }
}

export async function completeMaintenanceAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();

  const parsed = completeSchema.safeParse({
    maintenanceId: getValue(formData, "maintenanceId"),
    notes: getValue(formData, "notes"),
    cost: getValue(formData, "cost") || undefined,
  });

  if (!parsed.success) return validationFailure(parsed.error);

  try {
    const record = await prisma.maintenance.findUnique({
      where: { id: parsed.data.maintenanceId },
      select: {
        id: true,
        status: true,
        assetId: true,
        notes: true,
        asset: { select: { assetTag: true } },
      },
    });

    if (!record) {
      return { success: false, message: "This maintenance record no longer exists." };
    }

    if (record.status !== "IN_PROGRESS") {
      return {
        success: false,
        message: "Only maintenance that is in progress can be completed.",
      };
    }

    const combinedNotes = [record.notes, parsed.data.notes]
      .filter((value): value is string => Boolean(value && value.trim()))
      .join("\n\n");

    await prisma.$transaction(async tx => {
      await tx.maintenance.update({
        where: { id: record.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          notes: combinedNotes,
          ...(parsed.data.cost ? { cost: parsed.data.cost } : {}),
        },
      });

      await restoreAssetAfterMaintenance(tx, record.assetId);

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "MAINTENANCE_COMPLETED",
          module: "MAINTENANCE",
          entityType: "MAINTENANCE",
          entityId: record.id,
          description: `Completed maintenance for ${record.asset.assetTag}.`,
          metadata: {
            assetId: record.assetId,
            assetTag: record.asset.assetTag,
            cost: parsed.data.cost ?? null,
          },
        },
      });
    });

    revalidatePath("/");
    revalidatePath("/assets");

    return {
      success: true,
      message: `Maintenance completed for ${record.asset.assetTag}.`,
    };
  } catch (error) {
    console.error("MAINTENANCE_COMPLETE_FAILURE", error);
    return {
      success: false,
      message: "The maintenance could not be completed. Please try again.",
    };
  }
}

export async function cancelMaintenanceAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();

  const parsed = cancelSchema.safeParse({
    maintenanceId: getValue(formData, "maintenanceId"),
    reason: getValue(formData, "reason") || undefined,
  });

  if (!parsed.success) return validationFailure(parsed.error);

  try {
    const record = await prisma.maintenance.findUnique({
      where: { id: parsed.data.maintenanceId },
      select: {
        id: true,
        status: true,
        assetId: true,
        notes: true,
        asset: { select: { assetTag: true } },
      },
    });

    if (!record) {
      return { success: false, message: "This maintenance record no longer exists." };
    }

    if (record.status !== "SCHEDULED" && record.status !== "IN_PROGRESS") {
      return {
        success: false,
        message: "Only scheduled or in-progress maintenance can be cancelled.",
      };
    }

    const cancellationNote = parsed.data.reason
      ? `Cancelled: ${parsed.data.reason}`
      : "Cancelled.";
    const combinedNotes = [record.notes, cancellationNote]
      .filter((value): value is string => Boolean(value && value.trim()))
      .join("\n\n");

    await prisma.$transaction(async tx => {
      await tx.maintenance.update({
        where: { id: record.id },
        data: { status: "CANCELLED", notes: combinedNotes },
      });

      if (record.status === "IN_PROGRESS") {
        await restoreAssetAfterMaintenance(tx, record.assetId);
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "MAINTENANCE_CANCELLED",
          module: "MAINTENANCE",
          entityType: "MAINTENANCE",
          entityId: record.id,
          description: `Cancelled maintenance for ${record.asset.assetTag}.`,
          metadata: {
            assetId: record.assetId,
            assetTag: record.asset.assetTag,
            previousStatus: record.status,
            reason: parsed.data.reason ?? null,
          },
        },
      });
    });

    revalidatePath("/");
    revalidatePath("/assets");

    return {
      success: true,
      message: `Maintenance for ${record.asset.assetTag} was cancelled.`,
    };
  } catch (error) {
    console.error("MAINTENANCE_CANCEL_FAILURE", error);
    return {
      success: false,
      message: "The maintenance could not be cancelled. Please try again.",
    };
  }
}
