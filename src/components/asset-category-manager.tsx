"use client";

import { useState, type FormEvent } from "react";
import {
  createAssetCategoryAction,
  setAssetCategoryActiveAction,
  updateAssetCategoryAction,
} from "@/lib/asset-actions";
import type { AssetCategoryOption } from "@/lib/asset-inventory";

type Props = {
  categories: AssetCategoryOption[];
  onChanged: () => void;
};

type Editing = {
  id: string;
  name: string;
  description: string;
};

export default function AssetCategoryManager({ categories, onChanged }: Props) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity() || busy) return;
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const result = await createAssetCategoryAction(new FormData(form));
      if (!result.success) {
        setError(result.message);
        return;
      }
      form.reset();
      setMessage(result.message);
      onChanged();
    } catch {
      setError("The category could not be created. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    setBusy(true);
    setMessage("");
    setError("");

    const formData = new FormData();
    formData.set("id", editing.id);
    formData.set("name", editing.name);
    formData.set("description", editing.description);

    try {
      const result = await updateAssetCategoryAction(formData);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      setEditing(null);
      onChanged();
    } catch {
      setError("The category could not be updated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(category: AssetCategoryOption) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");

    const formData = new FormData();
    formData.set("id", category.id);
    formData.set("isActive", String(!category.isActive));

    try {
      const result = await setAssetCategoryActiveAction(formData);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      onChanged();
    } catch {
      setError("The category status could not be changed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <details className="asset-tool-panel asset-category-panel">
        <summary>
          <span>
            <strong>Manage asset categories</strong>
            <small>{categories.length} categories · active and inactive</small>
          </span>
          <span className="asset-tool-chevron">⌄</span>
        </summary>
        <div className="asset-category-body">
          <form className="asset-category-create" onSubmit={create}>
            <div>
              <label>
                New category name
                <input name="name" required minLength={2} maxLength={80} placeholder="e.g. Network Equipment" />
              </label>
              <label>
                Description
                <input name="description" maxLength={500} placeholder="Optional category note" />
              </label>
            </div>
            <button type="submit" className="inventory-primary-button" disabled={busy}>
              {busy ? "Saving..." : "+ Add category"}
            </button>
          </form>

          <div className="asset-category-list">
            {categories.length === 0 ? (
              <p className="asset-detail-empty-copy">No categories yet. Add one before registering assets.</p>
            ) : (
              categories.map(category => (
                <article key={category.id} className={category.isActive ? "" : "is-inactive"}>
                  <div>
                    <strong>{category.name}</strong>
                    <small>
                      {category.assetCount} active asset{category.assetCount === 1 ? "" : "s"}
                      {category.description ? ` · ${category.description}` : ""}
                    </small>
                  </div>
                  <span className={`asset-category-state ${category.isActive ? "is-active" : "is-inactive"}`}>
                    {category.isActive ? "ACTIVE" : "INACTIVE"}
                  </span>
                  <div className="asset-category-actions">
                    <button
                      type="button"
                      className="inventory-edit-trigger"
                      onClick={() =>
                        setEditing({
                          id: category.id,
                          name: category.name,
                          description: category.description ?? "",
                        })
                      }
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="asset-category-toggle"
                      onClick={() => void toggle(category)}
                      disabled={busy}
                    >
                      {category.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          {message && <div className="asset-tool-message is-success">{message}</div>}
          {error && <div className="asset-tool-message is-error">{error}</div>}
        </div>
      </details>

      {editing && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !busy) setEditing(null);
          }}
        >
          <section className="inventory-save-error-panel asset-category-edit-modal" role="dialog" aria-modal="true">
            <div className="inventory-eyebrow">ASSET INVENTORY / CATEGORY</div>
            <h2>Edit category</h2>
            <form onSubmit={saveEdit} className="asset-category-edit-form">
              <label>
                Category name *
                <input
                  value={editing.name}
                  onChange={event => setEditing({ ...editing, name: event.target.value })}
                  required
                  minLength={2}
                  maxLength={80}
                />
              </label>
              <label>
                Description
                <textarea
                  value={editing.description}
                  onChange={event => setEditing({ ...editing, description: event.target.value })}
                  rows={3}
                  maxLength={500}
                />
              </label>
              {error && <div className="asset-tool-message is-error">{error}</div>}
              <div className="inventory-modal-actions">
                <button
                  type="button"
                  className="inventory-secondary-button"
                  onClick={() => setEditing(null)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button type="submit" className="inventory-primary-button" disabled={busy}>
                  {busy ? "Saving..." : "Save category"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
