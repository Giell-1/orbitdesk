export const ASSET_BRANCHES = [
  "Aglayan Branch Office",
  "Kibawe Branch Office",
  "Kisolon Branch Office",
  "Malaybalay City Branch Office",
  "Manolo Fortich Branch Office",
  "Maramag Branch Office",
  "Valencia Branch Office",
  "Head Office",
  "BUGEMCO BCC",
  "BUGEMCO BLC",
  "BUGEMCO CAC",
  "BUGEMCO MART",
] as const;

export const ASSET_STATUSES = [
  "AVAILABLE",
  "ASSIGNED",
  "UNDER_MAINTENANCE",
  "DEFECTIVE",
  "RETIRED",
  "DISPOSED",
] as const;

export const ASSET_CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR"] as const;

export const ASSET_LIFECYCLE_STATUSES = [
  "AVAILABLE",
  "DEFECTIVE",
  "RETIRED",
  "DISPOSED",
] as const;

export const ASSET_SORTS = [
  "updated-desc",
  "updated-asc",
  "tag-asc",
  "tag-desc",
  "name-asc",
  "name-desc",
  "purchase-desc",
  "purchase-asc",
  "warranty-asc",
  "warranty-desc",
] as const;

export const ASSET_ATTENTION_FILTERS = [
  "INCOMPLETE",
  "WARRANTY_EXPIRING",
  "WARRANTY_EXPIRED",
  "INACTIVE_CUSTODIAN",
  "UNASSIGNED_DEFECTIVE",
  "STATUS_MISMATCH",
  "MAINTENANCE_WITHOUT_RECORD",
] as const;

export const ASSET_WARRANTY_WINDOW_DAYS = 90;
export const ASSET_DEPRECIATION_YEARS = 5;

export type AssetStatus = (typeof ASSET_STATUSES)[number];
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];
export type AssetLifecycleStatus = (typeof ASSET_LIFECYCLE_STATUSES)[number];
export type AssetSort = (typeof ASSET_SORTS)[number];
export type AssetAttentionFilter = (typeof ASSET_ATTENTION_FILTERS)[number];

export function prettyAssetValue(value: string) {
  return value.replaceAll("_", " ");
}
