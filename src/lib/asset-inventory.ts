import "server-only";

import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "./prisma";
import {
  ASSET_ATTENTION_FILTERS,
  ASSET_BRANCHES,
  ASSET_CONDITIONS,
  ASSET_LIFECYCLE_STATUSES,
  ASSET_SORTS,
  ASSET_STATUSES,
  ASSET_WARRANTY_WINDOW_DAYS,
  type AssetAttentionFilter,
  type AssetCondition,
  type AssetSort,
  type AssetStatus,
} from "./asset-constants";
import { getWarrantyAlertDays } from "./settings-keys";

export type AssetArchivedView = "ACTIVE" | "ARCHIVED" | "ALL";
export type AssetWarrantyFilter = "ALL" | "EXPIRING_90" | "EXPIRED";

export type AssetInventoryFilters = {
  q: string;
  status: "ALL" | AssetStatus;
  condition: "ALL" | AssetCondition;
  categoryId: string;
  branch: string;
  departmentId: string;
  warranty: AssetWarrantyFilter;
  attention: "ALL" | AssetAttentionFilter;
  archived: AssetArchivedView;
  sort: AssetSort;
  page: number;
};

export type AssetInventoryRow = {
  id: string;
  assetTag: string;
  name: string;
  categoryId: string;
  categoryName: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  propertyNumber: string | null;
  branch: string | null;
  location: string | null;
  departmentId: string | null;
  departmentName: string | null;
  condition: AssetCondition;
  status: AssetStatus;
  notes: string | null;
  purchaseDate: string | null;
  purchaseCost: string | null;
  warrantyExpiresAt: string | null;
  supplier: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  custodianName: string;
  custodianEmployeeId: string | null;
  custodianEmployeeStatus: boolean | null;
  custodianDepartmentName: string | null;
  assignmentId: string | null;
  assignedAt: string | null;
  activeMaintenanceId: string | null;
  activeMaintenanceStatus: string | null;
};

export type AssetCategoryOption = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  assetCount: number;
};

export type AssetDepartmentOption = {
  id: string;
  name: string;
  code: string | null;
};

export type AssetEmployeeOption = {
  id: string;
  fullName: string;
  employeeId: string | null;
  departmentName: string | null;
};

export type AssetInventoryOptions = {
  categories: AssetCategoryOption[];
  departments: AssetDepartmentOption[];
  employees: AssetEmployeeOption[];
  branches: string[];
};

export type AssetAttentionCounts = {
  incomplete: number;
  warrantyExpiring: number;
  warrantyExpired: number;
  inactiveCustodian: number;
  unassignedDefective: number;
  statusMismatch: number;
  maintenanceWithoutRecord: number;
};

export type AssetInventoryStats = {
  total: number;
  available: number;
  assigned: number;
  underMaintenance: number;
  defective: number;
  retired: number;
  disposed: number;
  archived: number;
};

export type AssetInventoryPage = {
  rows: AssetInventoryRow[];
  total: number;
  filteredTotal: number;
  page: number;
  pageSize: number;
  pageCount: number;
  stats: AssetInventoryStats;
  attention: AssetAttentionCounts;
  options: AssetInventoryOptions;
  warrantyWindowDays: number;
};

export type AssetViewerScope = {
  employeeId: string | null;
};

export const DEFAULT_ASSET_FILTERS: AssetInventoryFilters = {
  q: "",
  status: "ALL",
  condition: "ALL",
  categoryId: "ALL",
  branch: "ALL",
  departmentId: "ALL",
  warranty: "ALL",
  attention: "ALL",
  archived: "ACTIVE",
  sort: "updated-desc",
  page: 1,
};

const statusSet = new Set<string>([...ASSET_STATUSES, "ALL"]);
const conditionSet = new Set<string>([...ASSET_CONDITIONS, "ALL"]);
const sortSet = new Set<string>(ASSET_SORTS);
const attentionSet = new Set<string>([...ASSET_ATTENTION_FILTERS, "ALL"]);
const archivedSet = new Set<string>(["ACTIVE", "ARCHIVED", "ALL"]);
const warrantySet = new Set<string>(["ALL", "EXPIRING_90", "EXPIRED"]);
const branchSet = new Set<string>([...ASSET_BRANCHES, "ALL"]);

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export function parseAssetInventoryFilters(
  input: Record<string, string | string[] | undefined>
): AssetInventoryFilters {
  const status = firstValue(input.status).toUpperCase();
  const condition = firstValue(input.condition).toUpperCase();
  const sort = firstValue(input.sort);
  const attention = firstValue(input.attention).toUpperCase();
  const archived = firstValue(input.archived).toUpperCase();
  const warranty = firstValue(input.warranty).toUpperCase();
  const branch = firstValue(input.branch);
  const rawPage = Number(firstValue(input.page));

  return {
    q: firstValue(input.q).trim().slice(0, 120),
    status: statusSet.has(status) ? (status as AssetInventoryFilters["status"]) : "ALL",
    condition: conditionSet.has(condition)
      ? (condition as AssetInventoryFilters["condition"])
      : "ALL",
    categoryId: firstValue(input.categoryId) || "ALL",
    branch: branchSet.has(branch) ? branch : "ALL",
    departmentId: firstValue(input.departmentId) || "ALL",
    warranty: warrantySet.has(warranty)
      ? (warranty as AssetWarrantyFilter)
      : "ALL",
    attention: attentionSet.has(attention)
      ? (attention as AssetInventoryFilters["attention"])
      : "ALL",
    archived: archivedSet.has(archived)
      ? (archived as AssetArchivedView)
      : "ACTIVE",
    sort: sortSet.has(sort) ? (sort as AssetSort) : "updated-desc",
    page: Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1,
  };
}

export function normalizeAssetInventoryFilters(
  value: Partial<AssetInventoryFilters> | undefined
): AssetInventoryFilters {
  if (!value) return DEFAULT_ASSET_FILTERS;
  return parseAssetInventoryFilters({
    q: value.q,
    status: value.status,
    condition: value.condition,
    categoryId: value.categoryId,
    branch: value.branch,
    departmentId: value.departmentId,
    warranty: value.warranty,
    attention: value.attention,
    archived: value.archived,
    sort: value.sort,
    page: value.page === undefined ? undefined : String(value.page),
  });
}

function viewerWhere(scope?: AssetViewerScope): Prisma.AssetWhereInput | null {
  if (!scope) return null;
  if (!scope.employeeId) return { id: { equals: "__no_employee_link__" } };

  return {
    assignments: {
      some: {
        status: "ACTIVE",
        assignedToEmployeeId: scope.employeeId,
      },
    },
  };
}

function archivedWhere(view: AssetArchivedView): Prisma.AssetWhereInput {
  if (view === "ARCHIVED") return { archivedAt: { not: null } };
  if (view === "ALL") return {};
  return { archivedAt: null };
}

function searchWhere(query: string): Prisma.AssetWhereInput | null {
  if (!query) return null;

  return {
    OR: [
      { assetTag: { contains: query, mode: "insensitive" } },
      { name: { contains: query, mode: "insensitive" } },
      { serialNumber: { contains: query, mode: "insensitive" } },
      { propertyNumber: { contains: query, mode: "insensitive" } },
      { brand: { contains: query, mode: "insensitive" } },
      { model: { contains: query, mode: "insensitive" } },
      { supplier: { contains: query, mode: "insensitive" } },
      { location: { contains: query, mode: "insensitive" } },
      { notes: { contains: query, mode: "insensitive" } },
      { category: { is: { name: { contains: query, mode: "insensitive" } } } },
      {
        department: {
          is: { name: { contains: query, mode: "insensitive" } },
        },
      },
      {
        assignments: {
          some: {
            status: "ACTIVE",
            OR: [
              {
                assignedToEmployee: {
                  is: { fullName: { contains: query, mode: "insensitive" } },
                },
              },
              {
                assignedToEmployee: {
                  is: { employeeId: { contains: query, mode: "insensitive" } },
                },
              },
              {
                assignedTo: {
                  is: { fullName: { contains: query, mode: "insensitive" } },
                },
              },
            ],
          },
        },
      },
    ],
  };
}

function warrantyWindowEnd(days: number) {
  const end = new Date();
  end.setDate(end.getDate() + days);
  return end;
}

export function attentionWhere(
  attention: AssetAttentionFilter,
  warrantyWindowDays = ASSET_WARRANTY_WINDOW_DAYS
): Prisma.AssetWhereInput {
  const now = new Date();

  switch (attention) {
    case "INCOMPLETE":
      return {
        OR: [
          { serialNumber: null },
          { serialNumber: "" },
          { propertyNumber: null },
          { propertyNumber: "" },
          { purchaseDate: null },
          { purchaseCost: null },
          { warrantyExpiresAt: null },
          { supplier: null },
          { supplier: "" },
          { location: null },
          { location: "" },
          { departmentId: null },
        ],
      };
    case "WARRANTY_EXPIRING":
      return {
        warrantyExpiresAt: {
          gte: now,
          lte: warrantyWindowEnd(warrantyWindowDays),
        },
      };
    case "WARRANTY_EXPIRED":
      return { warrantyExpiresAt: { lt: now } };
    case "INACTIVE_CUSTODIAN":
      return {
        assignments: {
          some: {
            status: "ACTIVE",
            assignedToEmployee: { is: { isActive: false } },
          },
        },
      };
    case "UNASSIGNED_DEFECTIVE":
      return {
        status: "DEFECTIVE",
        assignments: { none: { status: "ACTIVE" } },
      };
    case "STATUS_MISMATCH":
      return {
        OR: [
          {
            status: "ASSIGNED",
            assignments: { none: { status: "ACTIVE" } },
          },
          {
            status: { not: "ASSIGNED" },
            assignments: { some: { status: "ACTIVE" } },
          },
        ],
      };
    case "MAINTENANCE_WITHOUT_RECORD":
      return {
        status: "UNDER_MAINTENANCE",
        maintenances: {
          none: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
        },
      };
  }
}

function filterWhere(
  filters: AssetInventoryFilters,
  warrantyWindowDays: number
): Prisma.AssetWhereInput {
  const parts: Prisma.AssetWhereInput[] = [];
  const search = searchWhere(filters.q);
  if (search) parts.push(search);

  if (filters.status !== "ALL") parts.push({ status: filters.status });
  if (filters.condition !== "ALL") parts.push({ condition: filters.condition });
  if (filters.categoryId !== "ALL") {
    parts.push({ categoryId: filters.categoryId });
  }
  if (filters.branch !== "ALL") parts.push({ branch: filters.branch });
  if (filters.departmentId !== "ALL") {
    parts.push({ departmentId: filters.departmentId });
  }

  if (filters.warranty === "EXPIRED") {
    parts.push({ warrantyExpiresAt: { lt: new Date() } });
  } else if (filters.warranty === "EXPIRING_90") {
    parts.push({
      warrantyExpiresAt: {
        gte: new Date(),
        lte: warrantyWindowEnd(warrantyWindowDays),
      },
    });
  }

  if (filters.attention !== "ALL") {
    parts.push(attentionWhere(filters.attention, warrantyWindowDays));
  }

  return parts.length ? { AND: parts } : {};
}

function orderByFor(sort: AssetSort): Prisma.AssetOrderByWithRelationInput[] {
  switch (sort) {
    case "updated-asc":
      return [{ updatedAt: "asc" }];
    case "tag-asc":
      return [{ assetTag: "asc" }];
    case "tag-desc":
      return [{ assetTag: "desc" }];
    case "name-asc":
      return [{ name: "asc" }];
    case "name-desc":
      return [{ name: "desc" }];
    case "purchase-desc":
      return [{ purchaseDate: { sort: "desc", nulls: "last" } }, { assetTag: "asc" }];
    case "purchase-asc":
      return [{ purchaseDate: { sort: "asc", nulls: "last" } }, { assetTag: "asc" }];
    case "warranty-asc":
      return [
        { warrantyExpiresAt: { sort: "asc", nulls: "last" } },
        { assetTag: "asc" },
      ];
    case "warranty-desc":
      return [
        { warrantyExpiresAt: { sort: "desc", nulls: "last" } },
        { assetTag: "asc" },
      ];
    case "updated-desc":
    default:
      return [{ updatedAt: "desc" }];
  }
}

async function getOptions(): Promise<AssetInventoryOptions> {
  const [categories, departments, employees] = await Promise.all([
    prisma.assetCategory.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
        _count: { select: { assets: { where: { archivedAt: null } } } },
      },
    }),
    prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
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
  ]);

  return {
    categories: categories.map(category => ({
      id: category.id,
      name: category.name,
      description: category.description,
      isActive: category.isActive,
      assetCount: category._count.assets,
    })),
    departments,
    employees: employees.map(employee => ({
      id: employee.id,
      fullName: employee.fullName,
      employeeId: employee.employeeId,
      departmentName: employee.department?.name ?? null,
    })),
    branches: [...ASSET_BRANCHES],
  };
}

async function getStats(
  baseWhere: Prisma.AssetWhereInput,
  warrantyWindowDays: number
): Promise<{ stats: AssetInventoryStats; attention: AssetAttentionCounts }> {
  const visibleActive = { AND: [{ archivedAt: null }, baseWhere] };
  const visibleAnyArchive = baseWhere;
  const now = new Date();

  const [
    statusGroups,
    archived,
    incomplete,
    warrantyExpiring,
    warrantyExpired,
    inactiveCustodian,
    unassignedDefective,
    statusMismatch,
    maintenanceWithoutRecord,
  ] = await Promise.all([
    prisma.asset.groupBy({
      by: ["status"],
      where: visibleActive,
      _count: { _all: true },
    }),
    prisma.asset.count({
      where: {
        AND: [visibleAnyArchive, { archivedAt: { not: null } }],
      },
    }),
    prisma.asset.count({ where: { AND: [visibleActive, attentionWhere("INCOMPLETE")] } }),
    prisma.asset.count({
      where: {
        AND: [
          visibleActive,
          {
            warrantyExpiresAt: {
              gte: now,
              lte: warrantyWindowEnd(warrantyWindowDays),
            },
          },
        ],
      },
    }),
    prisma.asset.count({
      where: { AND: [visibleActive, { warrantyExpiresAt: { lt: now } }] },
    }),
    prisma.asset.count({
      where: { AND: [visibleActive, attentionWhere("INACTIVE_CUSTODIAN")] },
    }),
    prisma.asset.count({
      where: { AND: [visibleActive, attentionWhere("UNASSIGNED_DEFECTIVE")] },
    }),
    prisma.asset.count({
      where: { AND: [visibleActive, attentionWhere("STATUS_MISMATCH")] },
    }),
    prisma.asset.count({
      where: {
        AND: [visibleActive, attentionWhere("MAINTENANCE_WITHOUT_RECORD")],
      },
    }),
  ]);

  const byStatus = new Map(
    statusGroups.map(group => [group.status, group._count._all])
  );

  return {
    stats: {
      total: statusGroups.reduce((sum, group) => sum + group._count._all, 0),
      available: byStatus.get("AVAILABLE") ?? 0,
      assigned: byStatus.get("ASSIGNED") ?? 0,
      underMaintenance: byStatus.get("UNDER_MAINTENANCE") ?? 0,
      defective: byStatus.get("DEFECTIVE") ?? 0,
      retired: byStatus.get("RETIRED") ?? 0,
      disposed: byStatus.get("DISPOSED") ?? 0,
      archived,
    },
    attention: {
      incomplete,
      warrantyExpiring,
      warrantyExpired,
      inactiveCustodian,
      unassignedDefective,
      statusMismatch,
      maintenanceWithoutRecord,
    },
  };
}

export async function queryAssetInventory(
  filtersInput: Partial<AssetInventoryFilters> | undefined,
  scope?: AssetViewerScope,
  pageSize = 20
): Promise<AssetInventoryPage> {
  const filters = normalizeAssetInventoryFilters(filtersInput);
  const warrantyWindowDays = await getWarrantyAlertDays();
  const scopeFilter = viewerWhere(scope);
  const baseParts: Prisma.AssetWhereInput[] = [];
  if (scopeFilter) baseParts.push(scopeFilter);
  const baseWhere: Prisma.AssetWhereInput = baseParts.length
    ? { AND: baseParts }
    : {};

  const where: Prisma.AssetWhereInput = {
    AND: [
      archivedWhere(filters.archived),
      baseWhere,
      filterWhere(filters, warrantyWindowDays),
    ],
  };

  const safePageSize = Math.min(Math.max(Math.floor(pageSize), 1), 5000);
  const [filteredTotal, options, health] = await Promise.all([
    prisma.asset.count({ where }),
    getOptions(),
    getStats(baseWhere, warrantyWindowDays),
  ]);

  const pageCount = Math.max(1, Math.ceil(filteredTotal / safePageSize));
  const page = Math.min(filters.page, pageCount);
  const rows = await prisma.asset.findMany({
    where,
    orderBy: orderByFor(filters.sort),
    skip: (page - 1) * safePageSize,
    take: safePageSize,
    include: {
      category: { select: { name: true } },
      department: { select: { name: true } },
      assignments: {
        where: { status: "ACTIVE" },
        orderBy: { assignedAt: "desc" },
        take: 1,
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
        },
      },
      maintenances: {
        where: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
        orderBy: { scheduledAt: "asc" },
        take: 1,
        select: { id: true, status: true },
      },
    },
  });

  return {
    rows: rows.map(asset => {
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
        propertyNumber: asset.propertyNumber,
        branch: asset.branch,
        location: asset.location,
        departmentId: asset.departmentId,
        departmentName: asset.department?.name ?? null,
        condition: asset.condition,
        status: asset.status,
        notes: asset.notes,
        purchaseDate: asset.purchaseDate?.toISOString() ?? null,
        purchaseCost: asset.purchaseCost?.toString() ?? null,
        warrantyExpiresAt: asset.warrantyExpiresAt?.toISOString() ?? null,
        supplier: asset.supplier,
        archivedAt: asset.archivedAt?.toISOString() ?? null,
        createdAt: asset.createdAt.toISOString(),
        updatedAt: asset.updatedAt.toISOString(),
        custodianName: employee?.fullName ?? legacyUser?.fullName ?? "",
        custodianEmployeeId: employee?.employeeId ?? null,
        custodianEmployeeStatus: employee?.isActive ?? null,
        custodianDepartmentName: employee?.department?.name ?? null,
        assignmentId: assignment?.id ?? null,
        assignedAt: assignment?.assignedAt.toISOString() ?? null,
        activeMaintenanceId: asset.maintenances[0]?.id ?? null,
        activeMaintenanceStatus: asset.maintenances[0]?.status ?? null,
      };
    }),
    total: health.stats.total,
    filteredTotal,
    page,
    pageSize: safePageSize,
    pageCount,
    stats: health.stats,
    attention: health.attention,
    options,
    warrantyWindowDays,
  };
}

export function isLifecycleStatus(value: string): boolean {
  return (ASSET_LIFECYCLE_STATUSES as readonly string[]).includes(value);
}
