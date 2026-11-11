"use client";

import { useRouter } from "next/navigation";
import type {
  AssetCategoryOption,
  AssetDepartmentOption,
  AssetEmployeeOption,
  AssetInventoryFilters,
  AssetInventoryRow,
} from "@/lib/asset-inventory";
import AssetRegisterDialog from "@/components/asset-register-dialog";
import AssetImportDialog from "@/components/asset-import-dialog";
import AssetExportButton from "@/components/asset-export-button";
import AssetCategoryManager from "@/components/asset-category-manager";
import AssetInventoryTable from "@/components/asset-inventory-table";

type SharedProps = {
  categories: AssetCategoryOption[];
  departments: AssetDepartmentOption[];
  employees: AssetEmployeeOption[];
};

export function AssetInventoryHeadingActions({
  categories,
  departments,
  employees,
  filters,
}: SharedProps & { filters: AssetInventoryFilters }) {
  const router = useRouter();

  return (
    <div className="assignment-heading-actions asset-heading-actions">
      <a href="/assignments" className="inventory-secondary-button">
        Assignments &amp; Transfers
      </a>
      <AssetExportButton filters={filters} />
      <AssetImportDialog onImported={() => router.refresh()} />
      <AssetRegisterDialog
        categories={categories.filter(category => category.isActive)}
        departments={departments}
        employees={employees}
        onSuccess={() => router.refresh()}
      />
    </div>
  );
}

export function AssetInventoryCategoryPanel({
  categories,
}: {
  categories: AssetCategoryOption[];
}) {
  const router = useRouter();
  return (
    <AssetCategoryManager
      categories={categories}
      onChanged={() => router.refresh()}
    />
  );
}

export function AssetInventoryTableClient({
  assets,
  categories,
  departments,
  canManage,
  emptyTitle,
  emptyCopy,
}: {
  assets: AssetInventoryRow[];
  categories: AssetCategoryOption[];
  departments: AssetDepartmentOption[];
  canManage: boolean;
  emptyTitle?: string;
  emptyCopy?: string;
}) {
  const router = useRouter();
  return (
    <AssetInventoryTable
      assets={assets}
      categories={categories}
      departments={departments}
      canManage={canManage}
      onChanged={() => router.refresh()}
      emptyTitle={emptyTitle}
      emptyCopy={emptyCopy}
    />
  );
}
