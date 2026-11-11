"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getEmployeeDirectoryData,
  getAvailableEmployeeAccounts,
} from "@/lib/employee-actions";
import EmployeeDirectory from "@/components/employee-directory";

type DirectoryData = Awaited<ReturnType<typeof getEmployeeDirectoryData>>;
type AccountData = Awaited<ReturnType<typeof getAvailableEmployeeAccounts>>;

export default function EmployeeDirectoryDashboard() {
  const [data, setData] = useState<DirectoryData | null>(null);
  const [accounts, setAccounts] = useState<AccountData>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [directory, availableAccounts] = await Promise.all([
        getEmployeeDirectoryData(),
        getAvailableEmployeeAccounts(),
      ]);

      setData(directory);
      setAccounts(availableAccounts);
    } catch {
      setError("Unable to load Employee Directory. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await loadDirectory();
    };
    void run();
  }, [loadDirectory]);

  if (loading && !data) {
    return (
      <div className="inventory-empty">
        <span>♙</span>
        <h3>Loading Employee Directory</h3>
        <p>Retrieving authorized employee records.</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="inventory-empty">
        <span>!</span>
        <h3>Unable to load employees</h3>
        <p>{error}</p>
        <button
          type="button"
          className="inventory-primary-button"
          onClick={() => void loadDirectory()}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <EmployeeDirectory
      employees={data.employees}
      departments={data.departments}
      availableAccounts={accounts}
      isSuperAdmin={true}
      onDataChanged={() => void loadDirectory()}
    />
  );
}
