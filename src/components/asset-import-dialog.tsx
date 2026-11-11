"use client";

import { useRef, useState, type ChangeEvent } from "react";
import {
  importAssetInventoryAction,
  previewAssetImportAction,
  type AssetImportPreview,
  type AssetImportResult,
} from "@/lib/asset-import-export-actions";

type Props = {
  onImported: () => void;
};

export default function AssetImportDialog({ onImported }: Props) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<AssetImportPreview | null>(null);
  const [result, setResult] = useState<AssetImportResult | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  function close() {
    if (busy) return;
    setOpen(false);
    reset();
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setPreview(null);
    setResult(null);
    setError("");
  }

  async function runPreview() {
    if (!file || busy) {
      setError("Choose a CSV file first.");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);

    const formData = new FormData();
    formData.set("file", file);

    try {
      const response = await previewAssetImportAction(formData);
      setPreview(response);
      if (!response.success && !("total" in response)) setError(response.message);
    } catch {
      setError("The CSV preview could not be generated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!file || busy) return;
    if (!window.confirm("Import all valid rows from this CSV into the inventory?")) return;

    setBusy(true);
    setError("");
    const formData = new FormData();
    formData.set("file", file);

    try {
      const response = await importAssetInventoryAction(formData);
      setResult(response);
      if (response.created > 0) onImported();
    } catch {
      setError("The import could not be completed. No further rows were processed.");
    } finally {
      setBusy(false);
    }
  }

  const errors = result?.errors ?? preview?.errors ?? [];
  const previewRows = preview?.preview ?? [];

  return (
    <>
      <button type="button" className="inventory-secondary-button" onClick={() => setOpen(true)}>
        Import CSV
      </button>

      {open && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section className="inventory-modal asset-import-modal" role="dialog" aria-modal="true" aria-labelledby="asset-import-title">
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">ASSET INVENTORY / BULK IMPORT</div>
                <h2 id="asset-import-title">Import assets from CSV</h2>
                <p>Validate up to 250 rows, review errors, then commit only the valid records.</p>
              </div>
              <button type="button" className="inventory-modal-close" onClick={close} aria-label="Close import dialog">×</button>
            </header>

            <div className="asset-import-body">
              <div className="asset-import-dropzone">
                <div>
                  <strong>{file ? file.name : "Choose a CSV file"}</strong>
                  <small>
                    {file
                      ? `${(file.size / 1024).toFixed(1)} KB selected`
                      : "Required columns: Asset Tag, Asset Name, Category, Branch. Maximum 2 MB."}
                  </small>
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={choose}
                  aria-label="CSV file"
                />
              </div>

              <div className="asset-import-links">
                <a href="/asset-import-template.csv" download>Download CSV template</a>
                <span>Use employee IDs in the Custodian column. Categories, departments, and custodians must already exist.</span>
              </div>

              {preview && (
                <div className="asset-import-summary">
                  <div>
                    <strong>{preview.total}</strong>
                    <span>rows read</span>
                  </div>
                  <div>
                    <strong>{preview.valid}</strong>
                    <span>ready to import</span>
                  </div>
                  <div className={errors.length ? "is-warning" : ""}>
                    <strong>{errors.length}</strong>
                    <span>rows with errors</span>
                  </div>
                </div>
              )}

              {previewRows.length > 0 && (
                <div className="asset-import-preview">
                  <h3>Preview</h3>
                  <div className="asset-import-preview-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Row</th>
                          <th>Asset tag</th>
                          <th>Name</th>
                          <th>Category</th>
                          <th>Branch</th>
                          <th>Custodian</th>
                          <th>Status</th>
                          <th>Validation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {previewRows.map(row => (
                          <tr key={row.row} className={row.errors.length ? "is-error" : "is-valid"}>
                            <td>{row.row}</td>
                            <td>{row.assetTag}</td>
                            <td>{row.name}</td>
                            <td>{row.category}</td>
                            <td>{row.branch}</td>
                            <td>{row.custodian || "—"}</td>
                            <td>{row.status}</td>
                            <td>{row.errors.length ? row.errors.join(" ") : "Ready"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {preview && (preview.total ?? 0) > previewRows.length && (
                    <small>Showing the first {previewRows.length} of {preview.total ?? 0} rows.</small>
                  )}
                </div>
              )}

              {errors.length > 0 && (
                <div className="asset-import-errors">
                  <h3>Rows needing attention</h3>
                  <ul>
                    {errors.slice(0, 20).map((rowError, index) => (
                      <li key={`${rowError.row}-${index}`}>
                        <strong>Row {rowError.row} · {rowError.assetTag}</strong>
                        <span>{rowError.message}</span>
                      </li>
                    ))}
                  </ul>
                  {errors.length > 20 && <small>Only the first 20 errors are shown.</small>}
                </div>
              )}

              {result && (
                <div className={`asset-tool-message ${result.success ? "is-success" : "is-error"}`}>
                  <strong>{result.message}</strong>
                  {result.failed > 0 && <span> {result.failed} row(s) were not imported.</span>}
                </div>
              )}
              {error && <div className="asset-tool-message is-error">{error}</div>}
            </div>

            <footer className="inventory-modal-actions">
              <button type="button" className="inventory-secondary-button" onClick={close} disabled={busy}>
                {result ? "Close" : "Cancel"}
              </button>
              <button type="button" className="inventory-secondary-button" onClick={() => void runPreview()} disabled={busy || !file}>
                {busy ? "Checking..." : "Preview & validate"}
              </button>
              <button
                type="button"
                className="inventory-primary-button"
                onClick={() => void commit()}
                disabled={busy || !file || !preview || preview.valid === 0}
              >
                {busy ? "Importing..." : `Import ${preview?.valid ?? 0} valid rows`}
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
