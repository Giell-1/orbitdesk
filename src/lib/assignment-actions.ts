"use server";

import "server-only";

import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { requireAssetManagement } from "./auth";

type ActionSuccess = {
  success: true;
  message: string;
  recordId: string;
};

type ActionFailure = {
  success: false;
  code: string;
  field: string;
  message: string;
};

type ActionResult = ActionSuccess | ActionFailure;

function textValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const assignSchema = z.object({
  assetId: z.string().trim().min(1, "Select an asset."),
  employeeId: z.string().trim().min(1, "Select an employee."),
  notes: z.string().trim().max(1000).optional(),
});

const transferSchema = z.object({
  assetId: z.string().trim().min(1, "Select an asset."),
  employeeId: z.string().trim().min(1, "Select the receiving employee."),
  reason: z.string().trim().min(3, "Enter a transfer reason.").max(1000),
});

const returnSchema = z.object({
  assetId: z.string().trim().min(1, "Select an asset."),
  returnStatus: z.enum([
    "AVAILABLE",
    "UNDER_MAINTENANCE",
    "DEFECTIVE",
    "RETIRED",
    "DISPOSED",
  ]),
  notes: z.string().trim().max(1000).optional(),
});

function invalidResult(field: string, message: string): ActionFailure {
  return { success: false, code: "validation", field, message };
}

function failure(code: string, field: string, message: string): ActionFailure {
  return { success: false, code, field, message };
}

function databaseFailure(operation: string, error: unknown): ActionFailure {
  console.error(`ORBITDESK_${operation}_FAILURE`, error);
  return failure(
    "database",
    "Database",
    "The operation could not be completed. No partial changes were saved. Please try again or contact the system administrator."
  );
}

function refreshAssetViews() {
  revalidatePath("/assets");
  revalidatePath("/employees");
  revalidatePath("/assignments");
  revalidatePath("/");
}

/** Assign an available asset to an active Employee Directory record. */
export async function assignAssetToEmployeeAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();
  const parsed = assignSchema.safeParse({
    assetId: textValue(formData, "assetId"),
    employeeId: textValue(formData, "employeeId"),
    notes: textValue(formData, "notes") || undefined,
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return invalidResult(issue?.path.join(".") || "Assignment", issue?.message || "Check the assignment details.");
  }

  const data = parsed.data;

  try {
    const result = await prisma.$transaction(async tx => {
      const asset = await tx.asset.findFirst({
        where: { id: data.assetId, archivedAt: null },
        select: { id: true, assetTag: true, name: true, status: true },
      });

      if (!asset) {
        return failure("asset-not-found", "Asset", "The selected asset does not exist or has been archived.");
      }

      if (asset.status !== "AVAILABLE") {
        return failure("asset-not-available", "Asset", "Only available assets can be assigned. Check the asset's current status.");
      }

      const employee = await tx.employee.findFirst({
        where: { id: data.employeeId, isActive: true },
        select: { id: true, fullName: true, departmentId: true },
      });

      if (!employee) {
        return failure("employee-unavailable", "Employee", "The selected employee is inactive or unavailable. Choose an active employee.");
      }

      const existingActive = await tx.assetAssignment.findFirst({
        where: { assetId: asset.id, status: "ACTIVE" },
        select: { id: true },
      });

      if (existingActive) {
        return failure("active-assignment-exists", "Assignment", "This asset already has an active assignment. Refresh the page and check its current custodian.");
      }

      // Conditional update prevents two concurrent requests from assigning the same unit.
      const claimed = await tx.asset.updateMany({
        where: { id: asset.id, archivedAt: null, status: "AVAILABLE" },
        data: { status: "ASSIGNED", departmentId: employee.departmentId },
      });

      if (claimed.count !== 1) {
        return failure("asset-state-changed", "Asset", "The asset's status changed before it could be assigned. Refresh and try again.");
      }

      const assignmentData: Prisma.AssetAssignmentUncheckedCreateInput = {
        assetId: asset.id,
        assignedToEmployeeId: employee.id,
        assignedToId: null,
        assignedById: user.id,
        status: "ACTIVE",
        notes: data.notes || null,
      };

      const assignment = await tx.assetAssignment.create({ data: assignmentData });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_ASSIGNED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET_ASSIGNMENT",
          entityId: assignment.id,
          description: `Assigned ${asset.assetTag} (${asset.name}) to ${employee.fullName}.`,
          metadata: {
            assetId: asset.id,
            assetTag: asset.assetTag,
            employeeId: employee.id,
            assignmentId: assignment.id,
          },
        },
      });

      return {
        success: true as const,
        message: `${asset.assetTag} was assigned to ${employee.fullName}.`,
        recordId: assignment.id,
      };
    });

    if (result.success) refreshAssetViews();
    return result;
  } catch (error) {
    return databaseFailure("ASSET_ASSIGNMENT", error);
  }
}

/** Transfer an assigned asset from its current custodian to another active Employee. */
export async function transferAssetToEmployeeAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();
  const parsed = transferSchema.safeParse({
    assetId: textValue(formData, "assetId"),
    employeeId: textValue(formData, "employeeId"),
    reason: textValue(formData, "reason"),
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return invalidResult(issue?.path.join(".") || "Transfer", issue?.message || "Check the transfer details.");
  }

  const data = parsed.data;

  try {
    const result = await prisma.$transaction(async tx => {
      const asset = await tx.asset.findFirst({
        where: { id: data.assetId, archivedAt: null },
        select: { id: true, assetTag: true, name: true, status: true },
      });

      if (!asset) {
        return failure("asset-not-found", "Asset", "The selected asset does not exist or has been archived.");
      }

      if (asset.status !== "ASSIGNED") {
        return failure("asset-not-assigned", "Asset", "Only currently assigned assets can be transferred.");
      }

      const activeAssignment = await tx.assetAssignment.findFirst({
        where: { assetId: asset.id, status: "ACTIVE" },
        include: {
          assignedToEmployee: {
            select: { id: true, fullName: true, departmentId: true },
          },
          assignedTo: { select: { id: true, fullName: true } },
        },
      });

      if (!activeAssignment) {
        return failure("assignment-not-found", "Assignment", "No active assignment was found for this asset. Review the asset record before transferring it.");
      }

      const employee = await tx.employee.findFirst({
        where: { id: data.employeeId, isActive: true },
        select: { id: true, fullName: true, departmentId: true },
      });

      if (!employee) {
        return failure("employee-unavailable", "Receiving Employee", "The receiving employee is inactive or unavailable. Choose an active employee.");
      }

      if (activeAssignment.assignedToEmployeeId === employee.id) {
        return failure("same-custodian", "Receiving Employee", "This employee is already the current custodian of the asset.");
      }

      const previousEmployeeName =
        activeAssignment.assignedToEmployee?.fullName ??
        activeAssignment.assignedTo?.fullName ??
        "Previous custodian (legacy account)";
      const now = new Date();

      const closed = await tx.assetAssignment.updateMany({
        where: { id: activeAssignment.id, status: "ACTIVE" },
        data: { status: "RETURNED", returnedAt: now },
      });

      if (closed.count !== 1) {
        return failure("assignment-state-changed", "Assignment", "This assignment was already changed by another request. Refresh the page before trying again.");
      }

      const newAssignmentData: Prisma.AssetAssignmentUncheckedCreateInput = {
        assetId: asset.id,
        assignedToEmployeeId: employee.id,
        assignedToId: null,
        assignedById: user.id,
        status: "ACTIVE",
        notes: `Created by transfer. Reason: ${data.reason}`,
      };

      const newAssignment = await tx.assetAssignment.create({ data: newAssignmentData });

      await tx.asset.update({
        where: { id: asset.id },
        data: { departmentId: employee.departmentId },
      });

      const transferData: Prisma.AssetTransferUncheckedCreateInput = {
        assetId: asset.id,
        fromUserId: activeAssignment.assignedToId,
        toUserId: null,
        fromEmployeeId: activeAssignment.assignedToEmployeeId,
        toEmployeeId: employee.id,
        fromDepartmentId: activeAssignment.assignedToEmployee?.departmentId ?? null,
        toDepartmentId: employee.departmentId,
        transferredById: user.id,
        reason: data.reason,
        transferredAt: now,
      };

      const transfer = await tx.assetTransfer.create({ data: transferData });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_TRANSFERRED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET_TRANSFER",
          entityId: transfer.id,
          description: `Transferred ${asset.assetTag} from ${previousEmployeeName} to ${employee.fullName}.`,
          metadata: {
            assetId: asset.id,
            assetTag: asset.assetTag,
            previousAssignmentId: activeAssignment.id,
            newAssignmentId: newAssignment.id,
            fromEmployeeId: activeAssignment.assignedToEmployeeId,
            toEmployeeId: employee.id,
            reason: data.reason,
          },
        },
      });

      return {
        success: true as const,
        message: `${asset.assetTag} was transferred to ${employee.fullName}.`,
        recordId: transfer.id,
      };
    });

    if (result.success) refreshAssetViews();
    return result;
  } catch (error) {
    return databaseFailure("ASSET_TRANSFER", error);
  }
}

/** Close the active assignment and return the asset to the chosen inventory status. */
export async function returnAssetToInventoryAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();
  const parsed = returnSchema.safeParse({
    assetId: textValue(formData, "assetId"),
    returnStatus: textValue(formData, "returnStatus") || "AVAILABLE",
    notes: textValue(formData, "notes") || undefined,
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return invalidResult(issue?.path.join(".") || "Return", issue?.message || "Check the return details.");
  }

  const data = parsed.data;

  try {
    const result = await prisma.$transaction(async tx => {
      const asset = await tx.asset.findFirst({
        where: { id: data.assetId, archivedAt: null },
        select: { id: true, assetTag: true, name: true, status: true },
      });

      if (!asset) {
        return failure("asset-not-found", "Asset", "The selected asset does not exist or has been archived.");
      }

      if (asset.status !== "ASSIGNED") {
        return failure("asset-not-assigned", "Asset", "Only assigned assets can be returned. Check the current asset status.");
      }

      const activeAssignment = await tx.assetAssignment.findFirst({
        where: { assetId: asset.id, status: "ACTIVE" },
        include: {
          assignedToEmployee: { select: { id: true, fullName: true } },
          assignedTo: { select: { id: true, fullName: true } },
        },
      });

      if (!activeAssignment) {
        return failure("assignment-not-found", "Assignment", "No active assignment was found. Review the asset record before returning it.");
      }

      const now = new Date();
      const closed = await tx.assetAssignment.updateMany({
        where: { id: activeAssignment.id, status: "ACTIVE" },
        data: {
          status: "RETURNED",
          returnedAt: now,
          notes: data.notes
            ? [activeAssignment.notes, `Return: ${data.notes}`].filter(Boolean).join("\n")
            : activeAssignment.notes,
        },
      });

      if (closed.count !== 1) {
        return failure("assignment-state-changed", "Assignment", "This assignment was already changed by another request. Refresh the page before trying again.");
      }

      // Throwing here is intentional: it rolls back the assignment closure if the asset state changed.
      const assetUpdate = await tx.asset.updateMany({
        where: { id: asset.id, archivedAt: null, status: "ASSIGNED" },
        data: { status: data.returnStatus, departmentId: null },
      });

      if (assetUpdate.count !== 1) {
        throw new Error("ASSET_STATE_CHANGED_DURING_RETURN");
      }

      const custodianName =
        activeAssignment.assignedToEmployee?.fullName ??
        activeAssignment.assignedTo?.fullName ??
        "the previous custodian";

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_RETURNED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET_ASSIGNMENT",
          entityId: activeAssignment.id,
          description: `Returned ${asset.assetTag} from ${custodianName}. New asset status: ${data.returnStatus}.`,
          metadata: {
            assetId: asset.id,
            assetTag: asset.assetTag,
            assignmentId: activeAssignment.id,
            previousEmployeeId: activeAssignment.assignedToEmployeeId,
            returnStatus: data.returnStatus,
            notes: data.notes || null,
          },
        },
      });

      return {
        success: true as const,
        message: `${asset.assetTag} was returned successfully. Its new status is ${data.returnStatus.replaceAll("_", " ")}.`,
        recordId: activeAssignment.id,
      };
    });

    if (result.success) refreshAssetViews();
    return result;
  } catch (error) {
    return databaseFailure("ASSET_RETURN", error);
  }
}

const replacementSchema = z.object({
  assetId: z.string().trim().min(1, "Select the old assigned asset."),
  replacementAssetId: z.string().trim().min(1, "Select the replacement asset."),
  oldAssetStatus: z.enum([
    "AVAILABLE",
    "UNDER_MAINTENANCE",
    "DEFECTIVE",
    "RETIRED",
    "DISPOSED",
  ]),
  reason: z.string().trim().min(3, "Enter a replacement reason.").max(1000),
});

class AssetReplacementConflictError extends Error {
  constructor() {
    super("ASSET_REPLACEMENT_STATE_CHANGED");
    this.name = "AssetReplacementConflictError";
  }
}

/** Replace an assigned unit with an available unit for the same active Employee. */
export async function replaceAssignedAssetAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await requireAssetManagement();
  const parsed = replacementSchema.safeParse({
    assetId: textValue(formData, "assetId"),
    replacementAssetId: textValue(formData, "replacementAssetId"),
    oldAssetStatus: textValue(formData, "oldAssetStatus"),
    reason: textValue(formData, "reason"),
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return invalidResult(issue?.path.join(".") || "Replacement", issue?.message || "Check the replacement details.");
  }

  const data = parsed.data;
  if (data.assetId === data.replacementAssetId) {
    return failure("same-asset", "Replacement Unit", "The old unit and replacement unit must be different assets.");
  }

  try {
    const result = await prisma.$transaction(async tx => {
      const [oldAsset, replacementAsset] = await Promise.all([
        tx.asset.findFirst({
          where: { id: data.assetId, archivedAt: null },
          select: { id: true, assetTag: true, name: true, status: true },
        }),
        tx.asset.findFirst({
          where: { id: data.replacementAssetId, archivedAt: null },
          select: { id: true, assetTag: true, name: true, status: true },
        }),
      ]);

      if (!oldAsset) return failure("old-asset-not-found", "Old Unit", "The currently assigned unit no longer exists or has been archived.");
      if (!replacementAsset) return failure("replacement-not-found", "Replacement Unit", "The replacement unit no longer exists or has been archived.");
      if (oldAsset.status !== "ASSIGNED") return failure("old-asset-not-assigned", "Old Unit", "Only an assigned unit can be replaced.");
      if (replacementAsset.status !== "AVAILABLE") return failure("replacement-not-available", "Replacement Unit", "The replacement unit is no longer available. Refresh the page and choose another unit.");

      const activeAssignment = await tx.assetAssignment.findFirst({
        where: { assetId: oldAsset.id, status: "ACTIVE" },
        include: {
          assignedToEmployee: {
            select: { id: true, fullName: true, departmentId: true, isActive: true },
          },
          assignedTo: { select: { id: true, fullName: true } },
        },
      });
      if (!activeAssignment) return failure("assignment-not-found", "Old Unit", "No active assignment was found for the old unit. Review its asset record before replacing it.");

      // Resolve older User-based assignments only when a linked Employee Directory record exists.
      const employee = activeAssignment.assignedToEmployee ?? (
        activeAssignment.assignedToId
          ? await tx.employee.findUnique({
              where: { linkedUserId: activeAssignment.assignedToId },
              select: { id: true, fullName: true, departmentId: true, isActive: true },
            })
          : null
      );
      if (!employee) return failure("employee-profile-required", "Current Custodian", "The current custodian has no linked Employee Directory record. Link or correct the employee profile before replacing this unit.");
      if (!employee.isActive) return failure("employee-inactive", "Current Custodian", "The current custodian is inactive. Reactivate or correct the employee record before issuing a replacement.");

      const replacementHasAssignment = await tx.assetAssignment.findFirst({
        where: { assetId: replacementAsset.id, status: "ACTIVE" },
        select: { id: true },
      });
      if (replacementHasAssignment) return failure("replacement-already-assigned", "Replacement Unit", "The selected replacement unit already has an active assignment. Refresh the inventory before continuing.");

      const now = new Date();
      const oldAssignmentNote = `Replacement processed for ${employee.fullName}. New unit: ${replacementAsset.assetTag}. Reason: ${data.reason}`;
      const updatedOldAssignmentNotes = [activeAssignment.notes, oldAssignmentNote].filter(Boolean).join("\n");

      // Conditional updates guard against concurrent replacement, transfer, or return requests.
      const closedAssignment = await tx.assetAssignment.updateMany({
        where: { id: activeAssignment.id, status: "ACTIVE" },
        data: { status: "RETURNED", returnedAt: now, notes: updatedOldAssignmentNotes },
      });
      if (closedAssignment.count !== 1) throw new AssetReplacementConflictError();

      const releasedOldAsset = await tx.asset.updateMany({
        where: { id: oldAsset.id, archivedAt: null, status: "ASSIGNED" },
        data: { status: data.oldAssetStatus, departmentId: null },
      });
      if (releasedOldAsset.count !== 1) throw new AssetReplacementConflictError();

      const claimedReplacement = await tx.asset.updateMany({
        where: { id: replacementAsset.id, archivedAt: null, status: "AVAILABLE" },
        data: { status: "ASSIGNED", departmentId: employee.departmentId },
      });
      if (claimedReplacement.count !== 1) throw new AssetReplacementConflictError();

      const newAssignmentData: Prisma.AssetAssignmentUncheckedCreateInput = {
        assetId: replacementAsset.id,
        assignedToEmployeeId: employee.id,
        assignedToId: null,
        assignedById: user.id,
        status: "ACTIVE",
        notes: `Replacement for ${oldAsset.assetTag}. Reason: ${data.reason}`,
      };
      const newAssignment = await tx.assetAssignment.create({ data: newAssignmentData });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "ASSET_REPLACED",
          module: "ASSET_INVENTORY",
          entityType: "ASSET_REPLACEMENT",
          entityId: newAssignment.id,
          description: `Replaced ${oldAsset.assetTag} with ${replacementAsset.assetTag} for ${employee.fullName}.`,
          metadata: {
            employeeId: employee.id,
            employeeName: employee.fullName,
            oldAssetId: oldAsset.id,
            oldAssetTag: oldAsset.assetTag,
            oldAssignmentId: activeAssignment.id,
            oldAssetFinalStatus: data.oldAssetStatus,
            replacementAssetId: replacementAsset.id,
            replacementAssetTag: replacementAsset.assetTag,
            replacementAssignmentId: newAssignment.id,
            reason: data.reason,
          },
        },
      });

      return {
        success: true as const,
        message: `${replacementAsset.assetTag} was issued to ${employee.fullName} as a replacement for ${oldAsset.assetTag}.`,
        recordId: newAssignment.id,
      };
    });

    if (result.success) refreshAssetViews();
    return result;
  } catch (error) {
    if (error instanceof AssetReplacementConflictError) {
      return failure("state-changed", "Asset Replacement", "An assignment or asset status changed while the replacement was being processed. No partial changes were saved. Refresh the page and try again.");
    }
    return databaseFailure("ASSET_REPLACEMENT", error);
  }
}
