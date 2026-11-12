"use client";

import { useCallback, useEffect, useState } from "react";
import { getSettings, updateSettingsAction } from "@/lib/settings-actions";
import type { SettingsValues } from "@/lib/settings-actions";

type SettingsData = SettingsValues;

function formatSavedAt(value: string | null) {
  if (!value) return "Not saved yet";

  return new Date(value).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function SettingsDashboard() {
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [organizationName, setOrganizationName] = useState("");
  const [organizationEmail, setOrganizationEmail] = useState("");
  const [organizationPhone, setOrganizationPhone] = useState("");
  const [organizationAddress, setOrganizationAddress] = useState("");
  const [defaultTheme, setDefaultTheme] = useState<"dark" | "light">("dark");
  const [ticketSlaHours, setTicketSlaHours] = useState(24);
  const [warrantyAlertDays, setWarrantyAlertDays] = useState(90);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const loadSettings = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError("");

    try {
      const result = await getSettings();
      setSettings(result);
      setOrganizationName(result.organizationName);
      setOrganizationEmail(result.organizationEmail);
      setOrganizationPhone(result.organizationPhone);
      setOrganizationAddress(result.organizationAddress);
      setDefaultTheme(result.defaultTheme);
      setTicketSlaHours(result.ticketSlaHours);
      setWarrantyAlertDays(result.warrantyAlertDays);
      setLastUpdatedAt(result.lastUpdatedAt);
    } catch {
      setError("Unable to load settings. Please try again.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSettings]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const result = await updateSettingsAction({
        organizationName,
        organizationEmail,
        organizationPhone,
        organizationAddress,
        defaultTheme,
        ticketSlaHours: Number(ticketSlaHours),
        warrantyAlertDays: Number(warrantyAlertDays),
      });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setSuccess(result.message);
      await loadSettings(false);
    } catch {
      setError("The settings could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !settings) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>⚙</span>
        <h3>Loading Settings</h3>
        <p>Retrieving organization details and system preferences.</p>
      </div>
    );
  }

  return (
    <section className="settings-page" aria-label="Settings">
      <div className="page-heading-row">
        <div>
          <div className="eyebrow">ADMINISTRATION / SYSTEM SETTINGS</div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Configure organization details, categories, accounts, and system preferences.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadSettings()}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </div>

      {error && (
        <div className="inventory-alert inventory-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="inventory-alert inventory-success" role="status">
          {success}
        </div>
      )}

      <form onSubmit={handleSave} className="settings-form">
        <div className="settings-grid">
          <article className="glass-card glass-card-inner settings-card">
            <div className="card-heading">
              <div>
                <h2 className="card-title">Organization Details</h2>
                <div className="card-caption">
                  Identity and contact information shown across OrbitDesk.
                </div>
              </div>
            </div>

            <div className="settings-field-grid">
              <label className="settings-field">
                <span>Organization name</span>
                <input
                  value={organizationName}
                  onChange={event => setOrganizationName(event.target.value)}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </label>

              <label className="settings-field">
                <span>Organization email</span>
                <input
                  type="email"
                  value={organizationEmail}
                  onChange={event => setOrganizationEmail(event.target.value)}
                  maxLength={190}
                  placeholder="support@organization.com"
                />
              </label>

              <label className="settings-field">
                <span>Organization phone</span>
                <input
                  value={organizationPhone}
                  onChange={event => setOrganizationPhone(event.target.value)}
                  maxLength={40}
                  placeholder="+63 900 000 0000"
                />
              </label>

              <label className="settings-field settings-field-wide">
                <span>Organization address</span>
                <textarea
                  value={organizationAddress}
                  onChange={event => setOrganizationAddress(event.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Street, city, province"
                />
              </label>
            </div>
          </article>

          <article className="glass-card glass-card-inner settings-card">
            <div className="card-heading">
              <div>
                <h2 className="card-title">System Preferences</h2>
                <div className="card-caption">
                  Defaults and alert thresholds for daily operations.
                </div>
              </div>
            </div>

            <div className="settings-field-grid">
              <label className="settings-field">
                <span>Default appearance</span>
                <select
                  value={defaultTheme}
                  onChange={event =>
                    setDefaultTheme(event.target.value as "dark" | "light")
                  }
                >
                  <option value="dark">Dark mode</option>
                  <option value="light">Light mode</option>
                </select>
              </label>

              <label className="settings-field">
                <span>Ticket SLA (hours)</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={ticketSlaHours}
                  onChange={event => setTicketSlaHours(Number(event.target.value))}
                />
              </label>

              <label className="settings-field">
                <span>Warranty alert window (days)</span>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={warrantyAlertDays}
                  onChange={event =>
                    setWarrantyAlertDays(Number(event.target.value))
                  }
                />
              </label>
            </div>

            <div className="settings-note">
              <strong>Linked modules:</strong> User accounts are managed in User Management and asset categories in Asset Inventory.
            </div>
          </article>
        </div>

        <div className="settings-actions">
          <span className="settings-saved-note">
            Last saved: {formatSavedAt(lastUpdatedAt)}
          </span>
          <button
            type="submit"
            className="primary-button"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </section>
  );
}