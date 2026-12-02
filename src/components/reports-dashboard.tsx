"use client";

import { useEffect, useState } from "react";
import { getReportsDashboardData } from "@/lib/report-actions";
import { generateTicketReport } from "@/lib/ticket-actions";

type ReportsData = Awaited<ReturnType<typeof getReportsDashboardData>>;
type ReportRange = ReportsData["range"]["key"];

const rangeOptions: Array<{ value: ReportRange; label: string }> = [
  { value: "7D", label: "7D" },
  { value: "30D", label: "30D" },
  { value: "90D", label: "90D" },
  { value: "12M", label: "12M" },
];

const assetStatusColors: Record<string, string> = {
  ASSIGNED: "#0f9b0f",
  AVAILABLE: "#facc15",
  UNDER_MAINTENANCE: "#7dd3fc",
  DEFECTIVE: "#fb6464",
  RETIRED: "#a78bfa",
  DISPOSED: "#94a3b8",
};

const ticketStatusColors: Record<string, string> = {
  PENDING: "#facc15",
  IN_PROGRESS: "#7dd3fc",
  RESOLVED: "#0f9b0f",
};

const priorityColors: Record<string, string> = {
  URGENT: "#fb6464",
  HIGH: "#fb923c",
  MEDIUM: "#facc15",
  LOW: "#7dd3fc",
};

const categoryColors = [
  "#0f9b0f",
  "#7dd3fc",
  "#facc15",
  "#a78bfa",
  "#fb923c",
  "#f472b6",
  "#94a3b8",
  "#3fbf3f",
];

function formatMoney(value: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "₱0.00";

  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatHours(value: number | null) {
  if (value === null) return "—";
  if (value < 24) return `${value.toFixed(1)}h`;

  const days = Math.floor(value / 24);
  const hours = Math.round(value % 24);
  return `${days}d ${hours}h`;
}

function shortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function percentage(count: number, total: number) {
  if (total === 0) return 0;
  return Math.round((count / total) * 1000) / 10;
}

function TrendChart({ data }: { data: ReportsData["volume"] }) {
  const width = 640;
  const height = 210;
  const left = 34;
  const right = 14;
  const top = 18;
  const bottom = 34;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const max = Math.max(
    1,
    ...data.map(item => Math.max(item.received, item.resolved))
  );
  const step = data.length > 1 ? chartWidth / (data.length - 1) : 0;
  const x = (index: number) =>
    left + (data.length === 1 ? chartWidth / 2 : index * step);
  const y = (value: number) => top + chartHeight - (value / max) * chartHeight;

  const receivedPoints = data.map((item, index) => ({
    x: x(index),
    y: y(item.received),
  }));
  const resolvedPoints = data.map((item, index) => ({
    x: x(index),
    y: y(item.resolved),
  }));

  const receivedLine = receivedPoints
    .map(point => `${point.x},${point.y}`)
    .join(" ");
  const resolvedLine = resolvedPoints
    .map(point => `${point.x},${point.y}`)
    .join(" ");
  const areaPath =
    receivedPoints.length > 0
      ? `M ${receivedPoints[0].x},${top + chartHeight} ${receivedPoints
          .map(point => `L ${point.x},${point.y}`)
          .join(" ")} L ${receivedPoints[receivedPoints.length - 1].x},${
          top + chartHeight
        } Z`
      : "";

  const labelIndices =
    data.length <= 8
      ? data.map((_, index) => index)
      : [
          0,
          Math.floor((data.length - 1) / 4),
          Math.floor((data.length - 1) / 2),
          Math.floor(((data.length - 1) * 3) / 4),
          data.length - 1,
        ].filter((value, index, values) => values.indexOf(value) === index);

  return (
    <div className="report-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Tickets received and resolved over the selected period"
      >
        <defs>
          <linearGradient id="reportVolumeFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f9b0f" stopOpacity=".24" />
            <stop offset="100%" stopColor="#0f9b0f" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 1, 2, 3, 4].map(index => {
          const tickValue = Math.round((max / 4) * (4 - index));
          const tickY = top + (chartHeight / 4) * index;

          return (
            <g key={index}>
              <line
                x1={left}
                y1={tickY}
                x2={width - right}
                y2={tickY}
                stroke="currentColor"
                opacity=".09"
                strokeDasharray="4 6"
              />
              <text
                x={left - 7}
                y={tickY + 3}
                textAnchor="end"
                fill="currentColor"
                opacity=".45"
                fontSize="8"
              >
                {tickValue}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#reportVolumeFill)" />}

        {data.length > 1 && (
          <>
            <polyline
              points={receivedLine}
              fill="none"
              stroke="#0f9b0f"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={resolvedLine}
              fill="none"
              stroke="#facc15"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity=".8"
            />
          </>
        )}

        {data.length <= 31 &&
          receivedPoints.map((point, index) => (
            <circle
              key={`received-${index}`}
              cx={point.x}
              cy={point.y}
              r="2.6"
              fill="#0f9b0f"
              stroke="#12251a"
              strokeWidth="1.5"
            />
          ))}

        {labelIndices.map(index => (
          <text
            key={`label-${index}`}
            x={x(index)}
            y={height - 10}
            textAnchor="middle"
            fill="currentColor"
            opacity=".48"
            fontSize="8.5"
          >
            {data[index]?.label}
          </text>
        ))}
      </svg>

      {data.every(item => item.received === 0 && item.resolved === 0) && (
        <span className="report-chart-empty">No ticket activity in this period</span>
      )}
    </div>
  );
}

function DistributionBars({
  items,
  total,
  colors,
}: {
  items: Array<{ key: string; label: string; count: number }>;
  total: number;
  colors: Record<string, string>;
}) {
  const max = Math.max(1, ...items.map(item => item.count));

  return (
    <div className="report-bars">
      {items.map(item => (
        <div className="report-bar-row" key={item.key}>
          <span title={item.label}>{item.label}</span>
          <div className="report-bar-track">
            <i
              style={{
                width: `${(item.count / max) * 100}%`,
                background: colors[item.key] ?? "#0f9b0f",
              }}
            />
          </div>
          <strong>{item.count}</strong>
          <small>{percentage(item.count, total)}%</small>
        </div>
      ))}
    </div>
  );
}

function Donut({
  items,
  total,
}: {
  items: Array<{ key: string; label: string; count: number }>;
  total: number;
}) {
  const activeItems = items.filter(item => item.count > 0);
  const segments = activeItems.map((item, index) => {
    const before = activeItems
      .slice(0, index)
      .reduce((sum, entry) => sum + entry.count, 0);
    const start = (before / Math.max(1, total)) * 360;
    const end = start + (item.count / Math.max(1, total)) * 360;

    return `${assetStatusColors[item.key] ?? "#0f9b0f"} ${start}deg ${end}deg`;
  });
  const gradient =
    segments.length > 0
      ? `conic-gradient(${segments.join(", ")})`
      : "conic-gradient(rgba(255,255,255,.08) 0deg 360deg)";

  return (
    <div className="report-donut-wrap">
      <div
        className="report-donut"
        style={{ background: gradient }}
        role="img"
        aria-label={`Asset distribution across ${total} assets`}
      >
        <div>
          <strong>{total.toLocaleString("en-PH")}</strong>
          <small>assets</small>
        </div>
      </div>

      <div className="report-donut-legend">
        {items.map(item => (
          <div key={item.key}>
            <span>
              <i style={{ background: assetStatusColors[item.key] }} />
              {item.label}
            </span>
            <strong>
              {item.count}
              <small>{percentage(item.count, total)}%</small>
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ReportsDashboard() {
  const [range, setRange] = useState<ReportRange>("30D");
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const result = await getReportsDashboardData("30D");
        if (!active) return;
        setData(result);
        setError("");
      } catch (cause) {
        if (!active) return;
        console.error("Reports load failed:", cause);
        setError("Unable to load reports and analytics. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  async function loadReports(nextRange: ReportRange) {
    const previousRange = range;
    setRange(nextRange);
    setLoading(true);
    setError("");
    setExportMessage("");
    setExportError("");

    try {
      const result = await getReportsDashboardData(nextRange);
      setData(result);
    } catch (cause) {
      console.error("Reports reload failed:", cause);
      setRange(previousRange);
      setError("Unable to refresh reports. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function exportTickets() {
    if (!data || exporting) return;

    setExporting(true);
    setExportMessage("");
    setExportError("");

    try {
      const result = await generateTicketReport({
        scope: "ALL",
        priority: "ALL",
        from: data.range.from,
        to: data.range.to,
      });

      if (!result.success) {
        setExportError(result.message);
        return;
      }

      const blob = new Blob([result.csv], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportMessage(`Downloaded ${result.count} ticket records.`);
    } catch (cause) {
      console.error("Ticket export failed:", cause);
      setExportError("The ticket export could not be generated. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>▥</span>
        <h3>Loading Reports &amp; Analytics</h3>
        <p>Aggregating helpdesk, inventory, and maintenance data.</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>!</span>
        <h3>Unable to load reports</h3>
        <p>{error}</p>
        <button
          type="button"
          className="inventory-primary-button"
          onClick={() => void loadReports(range)}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!data) return null;

  const totalTickets = data.overview.ticketsReceived;
  const totalAssets = data.overview.totalAssets;

  return (
    <section className="reports-page" aria-label="Reports and Analytics">
      <div className="inventory-heading embedded-inventory-heading">
        <div>
          <div className="inventory-eyebrow">
            ORBITDESK / INSIGHTS / REPORTS &amp; ANALYTICS
          </div>
          <h1>
            Reports &amp; <span>Analytics</span>
          </h1>
          <p>
            Live operational performance across helpdesk, inventory, and
            maintenance. Asset figures reflect the current inventory snapshot.
          </p>
        </div>

        <div className="embedded-inventory-heading-actions reports-heading-actions">
          <div className="report-range-switch" role="group" aria-label="Report period">
            {rangeOptions.map(option => (
              <button
                key={option.value}
                type="button"
                className={range === option.value ? "selected" : ""}
                onClick={() => void loadReports(option.value)}
                disabled={loading}
              >
                {option.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="inventory-secondary-button"
            onClick={() => void loadReports(range)}
            disabled={loading}
          >
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>

          <button
            type="button"
            className="inventory-primary-button"
            onClick={() => void exportTickets()}
            disabled={exporting}
          >
            {exporting ? "Exporting…" : "↓ Export Tickets CSV"}
          </button>
        </div>
      </div>

      <div className="reports-context">
        <span>{data.range.label}</span>
        <span>
          {data.range.from} → {data.range.to}
        </span>
        <span>Updated {shortDate(data.generatedAt)}</span>
      </div>

      {error && (
        <div className="inventory-alert inventory-error" role="alert">
          {error}
        </div>
      )}

      {exportMessage && (
        <div className="inventory-alert inventory-success" role="status">
          {exportMessage}
        </div>
      )}

      {exportError && (
        <div className="inventory-alert inventory-error" role="alert">
          {exportError}
        </div>
      )}

      <section className="inventory-stats embedded-inventory-stats report-kpis">
        <article className="inventory-stat">
          <span className="inventory-stat-icon">▤</span>
          <small>Tickets Received</small>
          <strong>{totalTickets.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">
            {data.overview.ticketsResolved.toLocaleString("en-PH")} resolved in
            this period
          </span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">✓</span>
          <small>Resolution Rate</small>
          <strong>
            {data.overview.resolutionRate === null
              ? "—"
              : `${data.overview.resolutionRate}%`}
          </strong>
          <span className="inventory-stat-note">
            {data.overview.cohortResolved.toLocaleString("en-PH")} of{" "}
            {totalTickets.toLocaleString("en-PH")} received tickets closed
          </span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">◷</span>
          <small>Avg. Resolution Time</small>
          <strong>{formatHours(data.overview.avgResolutionHours)}</strong>
          <span className="inventory-stat-note">
            Across tickets received in this period
          </span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">₱</span>
          <small>Maintenance Spend</small>
          <strong>{formatMoney(data.overview.maintenanceSpend)}</strong>
          <span className="inventory-stat-note">
            {data.overview.maintenanceCompleted.toLocaleString("en-PH")}{" "}
            completed work orders
          </span>
        </article>
      </section>

      <section className="report-fact-grid" aria-label="Current operational facts">
        <div>
          <small>Active Queue</small>
          <strong>{data.overview.activeTickets.toLocaleString("en-PH")}</strong>
          <span>tickets awaiting resolution</span>
        </div>
        <div>
          <small>Urgent Open</small>
          <strong>{data.overview.urgentTickets.toLocaleString("en-PH")}</strong>
          <span>urgent tickets active now</span>
        </div>
        <div>
          <small>Assets Tracked</small>
          <strong>{data.overview.totalAssets.toLocaleString("en-PH")}</strong>
          <span>active inventory records</span>
        </div>
        <div>
          <small>Under Maintenance</small>
          <strong>
            {data.overview.assetsUnderMaintenance.toLocaleString("en-PH")}
          </strong>
          <span>units currently in service</span>
        </div>
        <div>
          <small>Active Employees</small>
          <strong>{data.overview.activeEmployees.toLocaleString("en-PH")}</strong>
          <span>profiles marked active</span>
        </div>
        <div>
          <small>Inventory Value</small>
          <strong>{formatMoney(data.overview.inventoryValue)}</strong>
          <span>recorded purchase cost</span>
        </div>
      </section>

      <section className="reports-grid">
        <article className="report-card report-card-wide">
          <header className="report-card-heading">
            <div>
              <h2>Ticket Volume</h2>
              <p>Requests received and tickets resolved in the selected period.</p>
            </div>
            <div className="report-legend">
              <span><i style={{ background: "#0f9b0f" }} /> Received</span>
              <span><i style={{ background: "#facc15" }} /> Resolved</span>
            </div>
          </header>
          <TrendChart data={data.volume} />
        </article>

        <article className="report-card">
          <header className="report-card-heading">
            <div>
              <h2>Ticket Status</h2>
              <p>Tickets received in this period.</p>
            </div>
            <span className="inventory-record-count">
              {totalTickets.toLocaleString("en-PH")} TOTAL
            </span>
          </header>
          {totalTickets === 0 ? (
            <p className="report-empty-copy">No tickets were received in this period.</p>
          ) : (
            <DistributionBars
              items={data.ticketStatus.map(item => ({
                key: item.key,
                label: item.label,
                count: item.count,
              }))}
              total={totalTickets}
              colors={ticketStatusColors}
            />
          )}
        </article>

        <article className="report-card">
          <header className="report-card-heading">
            <div>
              <h2>Ticket Categories</h2>
              <p>Where support demand is coming from.</p>
            </div>
          </header>
          {data.ticketCategory.length === 0 ? (
            <p className="report-empty-copy">No categorized tickets in this period.</p>
          ) : (
            <DistributionBars
              items={data.ticketCategory.map(item => ({
                key: item.key,
                label: item.label,
                count: item.count,
              }))}
              total={totalTickets}
              colors={Object.fromEntries(
                data.ticketCategory.map((item, index) => [
                  item.key,
                  categoryColors[index % categoryColors.length],
                ])
              )}
            />
          )}
        </article>

        <article className="report-card">
          <header className="report-card-heading">
            <div>
              <h2>Priority Mix</h2>
              <p>Urgency of requests received in this period.</p>
            </div>
          </header>
          {totalTickets === 0 ? (
            <p className="report-empty-copy">No ticket priorities to display.</p>
          ) : (
            <DistributionBars
              items={data.ticketPriority}
              total={totalTickets}
              colors={priorityColors}
            />
          )}
        </article>

        <article className="report-card">
          <header className="report-card-heading">
            <div>
              <h2>Asset Distribution</h2>
              <p>Current status of all active inventory records.</p>
            </div>
          </header>
          <Donut items={data.assetStatus} total={totalAssets} />
        </article>

        <article className="report-card">
          <header className="report-card-heading">
            <div>
              <h2>Maintenance Snapshot</h2>
              <p>Current pipeline and completed service in this period.</p>
            </div>
          </header>

          <div className="report-mini-grid">
            {data.maintenanceStatus.map(item => (
              <div key={item.key}>
                <small>{item.label}</small>
                <strong>{item.count.toLocaleString("en-PH")}</strong>
              </div>
            ))}
          </div>

          <div className="report-maintenance-footer">
            <div>
              <small>Completed Spend</small>
              <strong>{formatMoney(data.overview.maintenanceSpend)}</strong>
            </div>
            <div>
              <small>Overdue</small>
              <strong className={data.overview.maintenanceOverdue > 0 ? "is-alert" : ""}>
                {data.overview.maintenanceOverdue}
              </strong>
            </div>
            <div>
              <small>Due in 7 Days</small>
              <strong>{data.overview.maintenanceUpcoming}</strong>
            </div>
          </div>

          <div className="report-type-split">
            {data.maintenanceType.map(item => (
              <div key={item.key}>
                <span>{item.label}</span>
                <strong>
                  {item.count} · {formatMoney(item.spend)}
                </strong>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="inventory-table-section report-table-section">
        <div className="inventory-section-heading">
          <div>
            <h2>Technician Workload</h2>
            <p>
              Current active queue compared with assignments and resolutions
              during the selected period.
            </p>
          </div>
          <span className="inventory-record-count">
            {data.technicians.length} TECHNICIANS
          </span>
        </div>

        {data.technicians.length === 0 ? (
          <div className="inventory-empty">
            <span>♙</span>
            <h3>No helpdesk technicians</h3>
            <p>Approved users with a helpdesk role will appear here.</p>
          </div>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table report-table">
              <thead>
                <tr>
                  <th>Technician</th>
                  <th>Role</th>
                  <th>Active Queue</th>
                  <th>Assigned in Period</th>
                  <th>Resolved in Period</th>
                  <th>Period Resolution</th>
                </tr>
              </thead>
              <tbody>
                {data.technicians.map(technician => (
                  <tr key={technician.id}>
                    <td>
                      <strong>{technician.fullName}</strong>
                      <small>Helpdesk staff</small>
                    </td>
                    <td>{technician.role}</td>
                    <td>{technician.active.toLocaleString("en-PH")}</td>
                    <td>{technician.assigned.toLocaleString("en-PH")}</td>
                    <td>{technician.resolved.toLocaleString("en-PH")}</td>
                    <td>
                      {technician.assigned === 0
                        ? "—"
                        : `${percentage(
                            technician.resolved,
                            technician.assigned
                          )}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="inventory-table-section report-table-section">
        <div className="inventory-section-heading">
          <div>
            <h2>Asset Categories</h2>
            <p>Largest equipment groups in the current inventory.</p>
          </div>
          <span className="inventory-record-count">
            {data.overview.totalAssets.toLocaleString("en-PH")} ASSETS
          </span>
        </div>

        {data.assetCategories.length === 0 ? (
          <div className="inventory-empty">
            <span>◈</span>
            <h3>No assets registered</h3>
            <p>Asset category distribution will appear once equipment is added.</p>
          </div>
        ) : (
          <div className="report-category-grid">
            {data.assetCategories.map((category, index) => (
              <div key={category.name}>
                <span
                  className="report-category-dot"
                  style={{
                    background: categoryColors[index % categoryColors.length],
                  }}
                />
                <div>
                  <strong>{category.name}</strong>
                  <small>
                    {category.count} asset{category.count === 1 ? "" : "s"} ·{" "}
                    {percentage(category.count, totalAssets)}%
                  </small>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
