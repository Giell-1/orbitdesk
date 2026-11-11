import { ASSET_DEPRECIATION_YEARS } from "./asset-constants";

export type AssetValuation = {
  ageYears: number | null;
  depreciation: number | null;
  bookValue: number | null;
  maintenanceCost: number;
  totalCostOfOwnership: number | null;
};

/**
 * Straight-line estimate with no residual value. This is deliberately an
 * estimate; the organization can replace it with finance-policy calculations.
 */
export function estimateAssetValuation(input: {
  purchaseCost: number | null;
  purchaseDate: string | null;
  maintenanceCost: number;
  asOf?: Date;
}): AssetValuation {
  const { purchaseCost, purchaseDate, maintenanceCost } = input;

  if (purchaseCost === null || !Number.isFinite(purchaseCost)) {
    return {
      ageYears: null,
      depreciation: null,
      bookValue: null,
      maintenanceCost,
      totalCostOfOwnership: null,
    };
  }

  const cost = Math.max(0, purchaseCost);
  const asOf = input.asOf ?? new Date();
  const purchased = purchaseDate ? new Date(purchaseDate) : null;
  const ageYears =
    purchased && !Number.isNaN(purchased.getTime())
      ? Math.max(0, (asOf.getTime() - purchased.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : null;

  if (ageYears === null) {
    return {
      ageYears: null,
      depreciation: null,
      bookValue: null,
      maintenanceCost,
      totalCostOfOwnership: cost + maintenanceCost,
    };
  }

  const depreciation = Math.min(
    cost,
    Math.max(0, (cost / ASSET_DEPRECIATION_YEARS) * ageYears)
  );

  return {
    ageYears,
    depreciation,
    bookValue: Math.max(0, cost - depreciation),
    maintenanceCost,
    totalCostOfOwnership: cost + maintenanceCost,
  };
}

export function formatMoney(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(value);
}
