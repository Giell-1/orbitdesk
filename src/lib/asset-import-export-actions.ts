"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { requireAssetAccess, requireAssetManagement } from "./auth";
import {
  ASSET_CONDITIONS,
  ASSET_LIFECYCLE_STATUSES,
  ASSET_BRANCHES,
} from "./asset-constants";
import {
  ASSET_IMPORT_COLUMNS,
  ASSET_IMPORT_HEADERS,
  parseAssetCsv,
  parseCsvDate,
  toCsv,
  type AssetImportRow,
} from "./asset-csv";
import {
  normalizeAssetInventoryFilters,
  queryAssetInventory,
  type AssetInventoryFilters,
} from "./asset-inventory";
import { getViewerEmployeeId } from "./asset-actions";

type NormalizedImport = {
  rowNumber: number;
  assetTag: string;
  name: string;
  categoryId: string;
  branch: string;
  departmentId: string | null;
  custodian: {
    id: string;
    fullName: string;
    departmentId: string | null;
  } | null;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  propertyNumber: string | null;
  purchaseDate: Date | null;
  purchaseCost: string | null;
  warrantyExpiresAt: Date | null;
  supplier: string | null;
  location: string | null;
  condition: (typeof ASSET_CONDITIONS)[number];
  status: (typeof ASSET_LIFECYCLE_STATUSES)[number];
  notes: string | null;
};

type ValidatedImport = {
  total: number;
  headerErrors: string[];
  errors: Array<{ row: number; assetTag: string; message: string }>;
  rows: NormalizedImport[];
  preview: Array<{
    row: number;
    assetTag: string;
    name: string;
    category: string;
    branch: string;
    custodian: string;
    status: string;
    errors: string[];
  }>;
};

function normalized(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

async function readImportFile(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a CSV file to import." as const, text: null };
  }
  if (file.size > 2 * 1024 * 1024) {
    return { error: "The CSV file must be 2 MB or smaller." as const, text: null };
  }
  if (
    file.type &&
    !file.type.includes("csv") &&
    !file.type.includes("text") &&
    !file.name.toLowerCase().endsWith(".csv")
  ) {
    return { error: "Upload a .csv file." as const, text: null };
  }
  return { error: null, text: await file.text() };
}

async function validateImport(textValue: string): Promise<ValidatedImport> {
  const parsed = parseAssetCsv(textValue);

  if (parsed.errors.length > 0) {
    return {
      total: parsed.rows.length,
      headerErrors: parsed.errors,
      errors: [],
      rows: [],
      preview: [],
    };
  }

  const [categories, departments, employees, existingAssets] =
    await Promise.all([
      prisma.assetCategory.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
      }),
      prisma.department.findMany({
        where: { isActive: true },
        select: { id: true, name: true, code: true },
      }),
      prisma.employee.findMany({
        where: { isActive: true },
        select: {
          id: true,
          fullName: true,
          employeeId: true,
          departmentId: true,
        },
      }),
      prisma.asset.findMany({
        select: {
          assetTag: true,
          serialNumber: true,
          propertyNumber: true,
        },
      }),
    ]);

  const categoryByName = new Map(
    categories.map(category => [normalized(category.name), category])
  );
  const departmentByName = new Map<string, (typeof departments)[number]>();
  for (const department of departments) {
    departmentByName.set(normalized(department.name), department);
    if (department.code) {
      departmentByName.set(normalized(department.code), department);
    }
  }
  const employeeByNumber = new Map(
    employees
      .filter(employee => employee.employeeId)
      .map(employee => [normalized(employee.employeeId), employee])
  );
  const branchByName = new Map(
    ASSET_BRANCHES.map(branch => [normalized(branch), branch])
  );

  const usedTags = new Set(existingAssets.map(asset => normalized(asset.assetTag)));
  const usedSerials = new Set(
    existingAssets
      .map(asset => normalized(asset.serialNumber))
      .filter(Boolean)
  );
  const usedProperties = new Set(
    existingAssets
      .map(asset => normalized(asset.propertyNumber))
      .filter(Boolean)
  );

  const errors: ValidatedImport["errors"] = [];
  const rows: NormalizedImport[] = [];
  const preview: ValidatedImport["preview"] = [];

  parsed.rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const rowErrors: string[] = [];
    const assetTag = row.assetTag.trim();
    const name = row.name.trim();

    if (!assetTag) rowErrors.push("Asset tag is required.");
    if (!name) rowErrors.push("Asset name is required.");

    const category = categoryByName.get(normalized(row.category));
    if (!row.category) rowErrors.push("Category is required.");
    else if (!category) {
      rowErrors.push(`Category "${row.category}" does not exist or is inactive.`);
    }

    const branch = branchByName.get(normalized(row.branch));
    if (!row.branch) rowErrors.push("Branch is required.");
    else if (!branch) rowErrors.push(`Branch "${row.branch}" is not valid.`);

    const department = row.department
      ? departmentByName.get(normalized(row.department))
      : null;
    if (row.department && !department) {
      rowErrors.push(
        `Department "${row.department}" does not exist or is inactive.`
      );
    }

    const custodian = row.custodianEmployeeId
      ? employeeByNumber.get(normalized(row.custodianEmployeeId))
      : null;
    if (row.custodianEmployeeId && !custodian) {
      rowErrors.push(
        `Custodian employee ID "${row.custodianEmployeeId}" is inactive or not found.`
      );
    }

    const conditionValue = normalized(row.condition)
      ? row.condition.trim().toUpperCase()
      : "GOOD";
    const condition = (ASSET_CONDITIONS as readonly string[]).includes(conditionValue)
      ? (conditionValue as (typeof ASSET_CONDITIONS)[number])
      : null;
    if (!condition) {
      rowErrors.push(
        `Condition must be one of: ${ASSET_CONDITIONS.join(", ")}.`
      );
    }

    const statusValue = normalized(row.status)
      ? row.status.trim().toUpperCase()
      : "AVAILABLE";
    const status = (ASSET_LIFECYCLE_STATUSES as readonly string[]).includes(
      statusValue
    )
      ? (statusValue as (typeof ASSET_LIFECYCLE_STATUSES)[number])
      : null;
    if (!status) {
      rowErrors.push(
        `Status must be one of: ${ASSET_LIFECYCLE_STATUSES.join(", ")}.`
      );
    }
    if (custodian && status && status !== "AVAILABLE") {
      rowErrors.push(
        "A row with a custodian must have an Available or blank status; the asset will be marked Assigned."
      );
    }

    const purchaseDate = row.purchaseDate
      ? parseCsvDate(row.purchaseDate)
      : null;
    if (row.purchaseDate && !purchaseDate) {
      rowErrors.push(`Purchase date "${row.purchaseDate}" is invalid.`);
    }
    if (purchaseDate && purchaseDate > new Date()) {
      rowErrors.push("Purchase date cannot be in the future.");
    }

    const warrantyExpiresAt = row.warrantyExpiresAt
      ? parseCsvDate(row.warrantyExpiresAt)
      : null;
    if (row.warrantyExpiresAt && !warrantyExpiresAt) {
      rowErrors.push(`Warranty date "${row.warrantyExpiresAt}" is invalid.`);
    }
    if (purchaseDate && warrantyExpiresAt && warrantyExpiresAt < purchaseDate) {
      rowErrors.push("Warranty expiration cannot be before the purchase date.");
    }

    const purchaseCost = row.purchaseCost.trim() || null;
    if (purchaseCost && !/^\d{1,10}(\.\d{1,2})?$/.test(purchaseCost)) {
      rowErrors.push("Purchase cost must be a positive number with up to two decimals.");
    }

    const tagKey = normalized(assetTag);
    const serialKey = normalized(row.serialNumber);
    const propertyKey = normalized(row.propertyNumber);

    if (tagKey && usedTags.has(tagKey)) {
      rowErrors.push("Asset tag is duplicated in the file or existing inventory.");
    }
    if (serialKey && usedSerials.has(serialKey)) {
      rowErrors.push("Serial number is duplicated in the file or existing inventory.");
    }
    if (propertyKey && usedProperties.has(propertyKey)) {
      rowErrors.push(
        "Property number is duplicated in the file or existing inventory."
      );
    }

    if (tagKey) usedTags.add(tagKey);
    if (serialKey) usedSerials.add(serialKey);
    if (propertyKey) usedProperties.add(propertyKey);

    const rowPreview = {
      row: rowNumber,
      assetTag: assetTag || "—",
      name: name || "—",
      category: category?.name ?? row.category,
      branch: branch ?? row.branch,
      custodian: custodian?.fullName ?? row.custodianEmployeeId,
      status: custodian ? "ASSIGNED" : status ?? row.status,
      errors: rowErrors,
    };
    preview.push(rowPreview);

    if (rowErrors.length > 0) {
      errors.push({
        row: rowNumber,
        assetTag: assetTag || "—",
        message: rowErrors.join(" "),
      });
      return;
    }

    rows.push({
      rowNumber,
      assetTag,
      name,
      categoryId: category!.id,
      branch: branch!,
      departmentId: department?.id ?? null,
      custodian: custodian
        ? {
            id: custodian.id,
            fullName: custodian.fullName,
            departmentId: custodian.departmentId,
          }
        : null,
      brand: row.brand || null,
      model: row.model || null,
      serialNumber: row.serialNumber || null,
      propertyNumber: row.propertyNumber || null,
      purchaseDate,
      purchaseCost,
      warrantyExpiresAt,
      supplier: row.supplier || null,
      location: row.location || null,
      condition: condition!,
      status: status!,
      notes: row.notes || null,
    });
  });

  return {
    total: parsed.rows.length,
    headerErrors: [],
    errors,
    rows,
    preview,
  };
}

export async function previewAssetImportAction(formData: FormData) {
  await requireAssetManagement();
  const file = await readImportFile(formData);
  if (file.error || file.text === null) {
    return {
      success: false as const,
      message: file.error ?? "The file could not be read.",
    };
  }

  const result = await validateImport(file.text);
  return {
    success: result.headerErrors.length === 0,
    message:
      result.headerErrors.length > 0
        ? result.headerErrors.join(" ")
        : `${result.rows.length} of ${result.total} rows are ready to import.`,
    total: result.total,
    valid: result.rows.length,
    errors: result.errors.slice(0, 100),
    preview: result.preview.slice(0, 12),
  };
}

export async function importAssetInventoryAction(formData: FormData) {
  const user = await requireAssetManagement();
  const file = await readImportFile(formData);
  if (file.error || file.text === null) {
    return {
      success: false as const,
      message: file.error ?? "The file could not be read.",
      created: 0,
      failed: 0,
      errors: [],
    };
  }

  const result = await validateImport(file.text);
  if (result.headerErrors.length > 0) {
    return {
      success: false as const,
      message: result.headerErrors.join(" "),
      created: 0,
      failed: 0,
      errors: [],
    };
  }

  let created = 0;
  const failures = [...result.errors];

  for (const row of result.rows) {
    try {
      await prisma.$transaction(async tx => {
        const asset = await tx.asset.create({
          data: {
            assetTag: row.assetTag,
            name: row.name,
            categoryId: row.categoryId,
            branch: row.branch,
            departmentId: row.custodian?.departmentId ?? row.departmentId,
            brand: row.brand,
            model: row.model,
            serialNumber: row.serialNumber,
            propertyNumber: row.propertyNumber,
            purchaseDate: row.purchaseDate,
            purchaseCost: row.purchaseCost,
            warrantyExpiresAt: row.warrantyExpiresAt,
            supplier: row.supplier,
            location: row.location,
            condition: row.condition,
            status: row.custodian ? "ASSIGNED" : row.status,
            notes: row.notes,
            createdById: user.id,
          },
        });

        if (row.custodian) {
          await tx.assetAssignment.create({
            data: {
              assetId: asset.id,
              assignedToEmployeeId: row.custodian.id,
              assignedToId: null,
              assignedById: user.id,
              status: "ACTIVE",
              notes: `Imported custodian assignment from CSV row ${row.rowNumber}.`,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: "ASSET_IMPORTED",
            module: "ASSET_INVENTORY",
            entityType: "ASSET",
            entityId: asset.id,
            description: `Imported asset ${row.assetTag} from CSV.`,
            metadata: {
              assetTag: row.assetTag,
              row: row.rowNumber,
              custodianEmployeeId: row.custodian?.id ?? null,
            },
          },
        });
      });

      created += 1;
    } catch (error) {
      console.error("ASSET_IMPORT_ROW_FAILURE", row.rowNumber, error);
      const dbError = error as { code?: string };
      failures.push({
        row: row.rowNumber,
        assetTag: row.assetTag,
        message:
          dbError.code === "P2002"
            ? "A unique asset tag, serial number, or property number was already taken while importing."
            : "The row could not be saved.",
      });
    }
  }

  if (created > 0) {
    revalidatePath("/assets");
    revalidatePath("/");
    revalidatePath("/employees");
    revalidatePath("/assignments");
  }

  return {
    success: created > 0,
    message:
      created > 0
        ? `${created} asset${created === 1 ? "" : "s"} imported.${
            failures.length ? ` ${failures.length} row(s) need attention.` : ""
          }`
        : "No assets were imported. Review the row errors and try again.",
    created,
    failed: failures.length,
    errors: failures.slice(0, 100),
  };
}

export async function exportAssetInventoryCsvAction(
  filtersInput?: Partial<AssetInventoryFilters>
) {
  const user = await requireAssetAccess();
  const canManage =
    user.systemRole === "SUPER_ADMIN" ||
    user.assetRole === "ASSET_MANAGER" ||
    user.assetRole === "ADMINISTRATOR";
  const filters = normalizeAssetInventoryFilters(filtersInput);
  const employeeId = canManage ? null : await getViewerEmployeeId(user.id);
  const result = await queryAssetInventory(
    { ...filters, page: 1 },
    canManage ? undefined : { employeeId },
    5000
  );

  const headers = [
    "Asset Tag",
    "Asset Name",
    "Category",
    "Branch",
    "Department",
    "Custodian",
    "Custodian Employee ID",
    "Brand",
    "Model",
    "Serial Number",
    "Property Number",
    "Purchase Date",
    "Purchase Cost",
    "Warranty Expiration",
    "Supplier",
    "Location",
    "Condition",
    "Status",
    "Archived At",
    "Notes",
    "Updated At",
  ];

  const rows = result.rows.map(asset => [
    asset.assetTag,
    asset.name,
    asset.categoryName,
    asset.branch,
    asset.departmentName,
    asset.custodianName,
    asset.custodianEmployeeId,
    asset.brand,
    asset.model,
    asset.serialNumber,
    asset.propertyNumber,
    asset.purchaseDate?.slice(0, 10) ?? "",
    asset.purchaseCost,
    asset.warrantyExpiresAt?.slice(0, 10) ?? "",
    asset.supplier,
    asset.location,
    asset.condition,
    asset.status,
    asset.archivedAt?.slice(0, 10) ?? "",
    asset.notes,
    asset.updatedAt.slice(0, 10),
  ]);

  return {
    success: true as const,
    filename: `orbitdesk-assets-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: toCsv(headers, rows),
    count: rows.length,
    truncated: result.filteredTotal > rows.length,
  };
}

export async function getAssetImportReferenceData() {
  await requireAssetManagement();
  const [categories, branches] = await Promise.all([
    prisma.assetCategory.findMany({
      where: { isActive: true },
      select: { name: true },
      orderBy: { name: "asc" },
    }),
    Promise.resolve(ASSET_BRANCHES),
  ]);

  return {
    categories: categories.map(category => category.name),
    branches: [...branches],
    columns: ASSET_IMPORT_COLUMNS.map(column => ASSET_IMPORT_HEADERS[column]),
  };
}

export type AssetImportPreview = Awaited<
  ReturnType<typeof previewAssetImportAction>
>;
export type AssetImportResult = Awaited<
  ReturnType<typeof importAssetInventoryAction>
>;
export type AssetImportRowShape = AssetImportRow;
