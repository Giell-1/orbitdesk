"use client";

import { useState } from "react";
import { exportAssetInventoryCsvAction } from "@/lib/asset-import-export-actions";
import type { AssetInventoryFilters } from "@/lib/asset-inventory";

type Props = {
  filters: Partial<AssetInventoryFilters>;
};

export default function AssetExportButton({ filters }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function download() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await exportAssetInventoryCsvAction(filters);
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(
        result.truncated
          ? `Exported ${result.count} rows. The export is capped at 5,000 assets.`
          : `Exported ${result.count} asset${result.count === 1 ? "" : "s"}.`
      );
    } catch (cause) {
      console.error("Asset export failed:", cause);
      setMessage("The CSV export could not be generated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="asset-export-control">
      <button
        type="button"
        className="inventory-secondary-button"
        onClick={() => void download()}
        disabled={busy}
      >
        {busy ? "Exporting..." : "Export CSV"}
      </button>
      {message && <small role="status">{message}</small>}
    </span>
  );
}
