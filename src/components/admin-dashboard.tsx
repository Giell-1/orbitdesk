"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { logoutAction } from "@/lib/auth-actions";
import UserManagement from "./user-management";
import EmployeeDirectoryDashboard from "./employee-directory-dashboard";
import AssetInventoryDashboard from "./asset-inventory-dashboard";
import HelpdeskDashboard from "./helpdesk-dashboard";
import MaintenanceDashboard from "./maintenance-dashboard";
import ReportsDashboard from "./reports-dashboard";
import AuditHistoryDashboard from "./audit-history-dashboard";
import SettingsDashboard from "./settings-dashboard";
import AmbientNetwork from "./ambient-network";
import HeroNetwork from "./hero-network";
import Icon from "./od-icon";
import ThemeToggle from "./theme-toggle";
import { useTheme } from "./theme-provider";

type AssetStats = {
  total: number;
  available: number;
  assigned: number;
  underMaintenance: number;
  defective: number;
  retired: number;
  disposed: number;
  activeEmployees: number;
};

type HelpdeskStats = {
  total: number;
  active: number;
  urgent: number;
  overdue: number;
  resolved: number;
  slaHours: number;
};

type MaintenanceStats = {
  active: number;
};

type RecentTicket = {
  id: string;
  ticketNumber: string;
  title: string | null;
  description: string;
  requesterName: string;
  branch: string | null;
  category: string | null;
  priority: string;
  status: string;
};

type RecentActivity = {
  id: string;
  action: string;
  module: string;
  description: string | null;
  actorName: string;
  createdAt: string;
};

type ActivityPoint = {
  date: string;
  label: string;
  shortLabel: string;
  created: number;
  resolved: number;
};

function recentTicketLabel(title: string | null, description: string) {
  const text = title?.trim() || description.trim();
  return text.length > 70 ? `${text.slice(0, 70).trimEnd()}…` : text;
}

const ticketCategoryLabels: Record<string, string> = {
  HARDWARE: "Hardware",
  SOFTWARE: "Software",
  NETWORK: "Network",
  PRINTER: "Printer",
  MICROSOFT_365: "Microsoft 365",
  ACCOUNT_ACCESS: "Account Access",
  OTHER: "Other",
};

const ticketStatusLabels: Record<string, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  OPEN: "Open",
  ASSIGNED: "Assigned",
  CLOSED: "Closed",
};

const ticketStatusClasses: Record<string, string> = {
  PENDING: "status-pending",
  IN_PROGRESS: "status-progress",
  RESOLVED: "status-resolved",
  OPEN: "status-pending",
  ASSIGNED: "status-progress",
  CLOSED: "status-resolved",
};

const ticketPriorityClasses: Record<string, string> = {
  LOW: "priority-low",
  MEDIUM: "priority-medium",
  HIGH: "priority-high",
  URGENT: "priority-urgent",
};

const moduleLabel: Record<string, string> = {
  HELPDESK: "Helpdesk",
  ASSET_INVENTORY: "Asset Inventory",
  MAINTENANCE: "Maintenance",
  USER_MANAGEMENT: "User Management",
  EMPLOYEE_DIRECTORY: "Employees",
  AUTH: "Authentication",
  SYSTEM: "System",
};

const navigationGroups: {
  section: string;
  items: { label: string; icon: Parameters<typeof Icon>[0]["name"]; route?: string; badge?: string }[];
}[] = [
  {
    section: "Operations",
    items: [
      { label: "Dashboard", icon: "dashboard" },
      { label: "Helpdesk Tickets", icon: "tickets" },
      { label: "Asset Inventory", icon: "assets" },
    ],
  },
  {
    section: "Asset Lifecycle",
    items: [
      { label: "Assignments & Transfers", icon: "transfer", route: "/assignments" },
      { label: "Maintenance", icon: "maintenance" },
    ],
  },
  {
    section: "Organization",
    items: [
      { label: "Employees", icon: "employees" },
      { label: "User Management", icon: "users" },
      { label: "Reports & Analytics", icon: "reports" },
      { label: "Audit History", icon: "audit" },
    ],
  },
  {
    section: "System",
    items: [{ label: "Settings", icon: "settings" }],
  },
];

function relativeTime(value: string) {
  const then = new Date(value).getTime();
  const diff = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(value).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

const activityIcon: Record<string, Parameters<typeof Icon>[0]["name"]> = {
  HELPDESK: "tickets",
  ASSET_INVENTORY: "assets",
  MAINTENANCE: "maintenance",
  USER_MANAGEMENT: "users",
  EMPLOYEE_DIRECTORY: "employees",
  AUTH: "users",
  SYSTEM: "settings",
};

function TicketActivityChart({ activity }: { activity: ActivityPoint[] }) {
  const [range, setRange] = useState(7);
  const [hover, setHover] = useState<number | null>(null);

  const series = activity.slice(-range);
  const max = Math.max(4, ...series.map(point => Math.max(point.created, point.resolved)));
  const width = 640;
  const height = 196;
  const padX = 14;
  const padY = 18;
  const step = series.length > 1 ? (width - padX * 2) / (series.length - 1) : 0;

  const toPoints = (key: "created" | "resolved") =>
    series
      .map((point, index) => {
        const x = padX + index * step;
        const y = padY + (1 - point[key] / max) * (height - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const createdPoints = toPoints("created");
  const resolvedPoints = toPoints("resolved");
  const totalCreated = series.reduce((sum, point) => sum + point.created, 0);
  const totalResolved = series.reduce((sum, point) => sum + point.resolved, 0);
  const hoverPoint = hover !== null ? series[hover] : null;

  return (
    <>
      <div className="card-heading">
        <div>
          <h2 className="card-title">Ticket Activity</h2>
          <div className="card-caption">
            {totalCreated} received · {totalResolved} resolved in the last {range} days
          </div>
        </div>
        <div className="report-range-switch" role="group" aria-label="Chart range">
          {[7, 14, 30].map(item => (
            <button
              key={item}
              type="button"
              className={range === item ? "is-active" : ""}
              onClick={() => {
                setRange(item);
                setHover(null);
              }}
            >
              {item}D
            </button>
          ))}
        </div>
      </div>

      <div className="od-chart">
        <div className="od-chart-y">
          {[max, Math.round((max * 2) / 3), Math.round(max / 3), 0].map((value, index) => (
            <span key={index}>{value}</span>
          ))}
        </div>
        <div className="od-chart-plot">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Ticket activity for the last ${range} days`}>
            <defs>
              <linearGradient id="odArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4ade80" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3].map(row => (
              <line
                key={row}
                x1={padX}
                x2={width - padX}
                y1={padY + (row * (height - padY * 2)) / 3}
                y2={padY + (row * (height - padY * 2)) / 3}
                stroke="currentColor"
                opacity="0.09"
                strokeDasharray="3 7"
              />
            ))}
            <polygon
              points={`${padX},${height - padY} ${createdPoints} ${width - padX},${height - padY}`}
              fill="url(#odArea)"
            />
            <polyline
              points={resolvedPoints}
              fill="none"
              stroke="#2dd4bf"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.75"
              strokeDasharray="5 5"
            />
            <polyline
              points={createdPoints}
              fill="none"
              stroke="#4ade80"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {series.map((point, index) => {
              const x = padX + index * step;
              const y = padY + (1 - point.created / max) * (height - padY * 2);
              return (
                <g key={point.date}>
                  <circle
                    cx={x}
                    cy={y}
                    r={hover === index ? 5 : 3}
                    fill="#4ade80"
                    stroke="#0c1114"
                    strokeWidth="2"
                  />
                  <rect
                    x={x - step / 2}
                    y={0}
                    width={Math.max(step, 12)}
                    height={height}
                    fill="transparent"
                    onMouseEnter={() => setHover(index)}
                    onMouseLeave={() => setHover(null)}
                  />
                </g>
              );
            })}
          </svg>

          {hoverPoint && hover !== null && (
            <div
              className="od-chart-tip"
              style={{
                left: `${((padX + hover * step) / width) * 100}%`,
                top: 8,
              }}
            >
              <strong>{hoverPoint.label}</strong>
              <span><i className="key-dot" /> {hoverPoint.created} received</span>
              <span><i className="key-dot" style={{ background: "#2dd4bf" }} /> {hoverPoint.resolved} resolved</span>
            </div>
          )}

          <div className="od-chart-x">
            {series
              .filter((_, index) => index === 0 || index === series.length - 1 || index === Math.floor(series.length / 2))
              .map(point => (
                <span key={point.date}>{point.label}</span>
              ))}
          </div>
        </div>
      </div>

      <div className="chart-legend">
        <span><i className="legend-dot" /> Tickets received</span>
        <span><i className="legend-dot" style={{ background: "#2dd4bf" }} /> Tickets resolved</span>
      </div>
    </>
  );
}

function MiniTrend({ value }: { value: number }) {
  const bars = [38, 55, 44, 66, 52, 78, Math.min(96, 58 + value * 4)];
  return (
    <div className="od-mini-trend" aria-hidden="true">
      {bars.map((bar, index) => (
        <span key={index} style={{ height: `${bar}%` }} />
      ))}
    </div>
  );
}

export default function AdminDashboard({
  adminName,
  defaultTheme,
  greeting,
  assetStats,
  helpdeskStats,
  maintenanceStats,
  recentTickets,
  recentActivity,
  ticketActivity,
}: {
  adminName: string;
  defaultTheme: "dark" | "light";
  greeting: string;
  assetStats: AssetStats;
  helpdeskStats: HelpdeskStats;
  maintenanceStats: MaintenanceStats;
  recentTickets: RecentTicket[];
  recentActivity: RecentActivity[];
  ticketActivity: ActivityPoint[];
}) {
  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [dragStartX, setDragStartX] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const router = useRouter();
  const { theme, applyDefault } = useTheme();

  useEffect(() => {
    applyDefault(defaultTheme);
  }, [applyDefault, defaultTheme]);

  const assetPercent = useCallback(
    (value: number) =>
      assetStats.total === 0 ? "0%" : `${(value / assetStats.total) * 100}%`,
    [assetStats.total]
  );

  const assetShare = useCallback(
    (value: number) =>
      assetStats.total === 0 ? "0.0" : ((value / assetStats.total) * 100).toFixed(1),
    [assetStats.total]
  );

  const [search, setSearch] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [scrollPercent, setScrollPercent] = useState(0);

  useEffect(() => {
    const updateScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setScrollPercent(scrollable > 0 ? Math.round((window.scrollY / scrollable) * 100) : 0);
    };
    window.addEventListener("scroll", updateScroll, { passive: true });
    updateScroll();
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  const filteredTickets = useMemo(
    () =>
      recentTickets.filter((ticket) =>
        `${ticket.ticketNumber} ${ticket.title} ${ticket.requesterName} ${ticket.category} ${ticket.status}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [recentTickets, search]
  );

  const initials = adminName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join("");

  const pageSubtitle: Record<string, string> = {
    Dashboard: "Command Center",
    "Helpdesk Tickets": "Support Operations",
    "Asset Inventory": "Equipment Registry",
    "Assignments & Transfers": "Asset Lifecycle",
    Maintenance: "Service & Repairs",
    Employees: "Employee Directory",
    "User Management": "Access Control",
    "Reports & Analytics": "Insights & Reporting",
    "Audit History": "System Ledger",
    Settings: "Configuration",
  };

  const today = new Date().toLocaleDateString("en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div
      className={activePage === "Dashboard" ? "app-root od-admin-shell" : "app-root"}
      data-theme={theme}
      onPointerDown={(event) => {
        if (event.clientX < 285) setDragStartX(event.clientX);
      }}
      onPointerUp={(event) => {
        if (dragStartX === null) return;
        const distance = event.clientX - dragStartX;

        if (window.innerWidth > 900) {
          if (sidebarHidden && dragStartX < 35 && distance > 65) {
            setSidebarHidden(false);
          } else if (!sidebarHidden && dragStartX < 280 && distance < -65) {
            setSidebarHidden(true);
          }
        } else {
          if (!mobileOpen && dragStartX < 35 && distance > 65) {
            setMobileOpen(true);
          } else if (mobileOpen && distance < -65) {
            setMobileOpen(false);
          }
        }

        setDragStartX(null);
      }}
      onPointerCancel={() => setDragStartX(null)}
    >
      {activePage === "Dashboard" && <AmbientNetwork variant="mesh" />}
      <div className="app-shell">
        {sidebarHidden && (
          <button
            className="sidebar-edge-handle"
            aria-label="Show sidebar"
            onClick={() => setSidebarHidden(false)}
            title="Show navigation"
          >
            ›
          </button>
        )}
        <aside
          className={`sidebar ${sidebarHidden ? "sidebar-hidden" : ""} ${mobileOpen ? "mobile-open" : ""}`}
        >
          <div className="od-brand">
            <span className="od-brand-mark"><Icon name="orbit" /></span>
            <span className="od-brand-copy">
              <strong>OrbitDesk</strong>
              <span>ICT Command Center</span>
            </span>
            <button
              type="button"
              className="od-collapse-button"
              aria-label="Hide navigation"
              title="Collapse navigation"
              onClick={() => {
                if (window.innerWidth > 900) {
                  setSidebarHidden(true);
                } else {
                  setMobileOpen(false);
                }
              }}
            >
              <Icon name="chevronLeft" size={16} />
            </button>
          </div>

          {navigationGroups.map(group => (
            <div key={group.section} className="od-nav-group">
              <div className="nav-section">{group.section}</div>
              <nav className="nav-list" aria-label={`${group.section} navigation`}>
                {group.items.map(item => {
                  const liveBadge =
                    item.label === "Helpdesk Tickets"
                      ? helpdeskStats.active
                      : item.label === "Maintenance"
                        ? maintenanceStats.active
                        : null;
                  const badge =
                    liveBadge !== null
                      ? liveBadge > 0
                        ? liveBadge
                        : null
                      : item.badge ?? null;

                  return (
                    <button
                      key={item.label}
                      title={item.label}
                      className={`nav-item ${activePage === item.label ? "active" : ""}`}
                      onClick={() => {
                        if (item.route) {
                          router.push(item.route);
                          return;
                        }
                        setActivePage(item.label);
                        setMobileOpen(false);
                      }}
                    >
                      <Icon name={item.icon} />
                      <span className="nav-label">{item.label}</span>
                      {badge !== null && <span className="nav-badge">{badge}</span>}
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}

          <div className="sidebar-spacer" />

          <div className="od-sidebar-signal">
            <div className="od-signal-head">
              <span>Support Load</span>
              <b>{helpdeskStats.active}/{helpdeskStats.total}</b>
            </div>
            <div className="od-signal-bar">
              <i
                style={{
                  width: `${Math.min(
                    100,
                    helpdeskStats.total === 0
                      ? 0
                      : Math.max(6, (helpdeskStats.active / helpdeskStats.total) * 100)
                  )}%`,
                }}
              />
            </div>
            <div className="od-signal-grid">
              <span><b>{helpdeskStats.urgent}</b>Urgent</span>
              <span><b>{helpdeskStats.overdue}</b>Past SLA</span>
              <span><b>{maintenanceStats.active}</b>Service</span>
            </div>
          </div>

          <div className="sidebar-status">
            <i className="status-dot" />
            <span>Workspace active · {helpdeskStats.active} open tickets</span>
          </div>

          <div className="od-sidebar-user">
            <div className="avatar">{initials || "OD"}</div>
            <div className="od-sidebar-user-copy">
              <strong>{adminName}</strong>
              <span>System Administrator</span>
            </div>
            <form action={logoutAction}>
              <button className="icon-button" type="submit" title="Sign out" aria-label="Sign out">
                <Icon name="logout" size={16} />
              </button>
            </form>
          </div>
          <div className="sidebar-footer">ORBITDESK v0.1.0 · LOCAL</div>
        </aside>

        <main className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <button
                className="icon-button mobile-menu-button"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                <Icon name="menu" />
              </button>
              <div className="od-header-context">
                <div className="od-breadcrumb">
                  OrbitDesk <span>/</span> <b>{pageSubtitle[activePage] ?? activePage}</b>
                </div>
                <h1 className="od-header-title">{activePage}</h1>
              </div>
              {activePage === "Dashboard" || activePage === "Helpdesk Tickets" ? (
                <div className="search-box">
                  <Icon name="search" size={15} />
                  <input
                    aria-label="Search recent tickets"
                    placeholder="Search tickets, requesters, categories..."
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      if (activePage !== "Helpdesk Tickets") setActivePage("Dashboard");
                    }}
                  />
                  <span>⌘K</span>
                </div>
              ) : null}
            </div>

            <div className="topbar-actions">
              <ThemeToggle />

              <div className="header-popover-wrap">
                <button
                  className="icon-button od-notify-button"
                  aria-label="Notifications"
                  onClick={() => setShowNotifications(!showNotifications)}
                >
                  <Icon name="bell" />
                  {helpdeskStats.active > 0 && <i className="od-notify-dot" />}
                </button>
                {showNotifications && (
                  <div className="popover-panel">
                    <div className="popover-title">Notifications</div>
                    <div className="popover-line">
                      <strong>{helpdeskStats.urgent}</strong> urgent ticket
                      {helpdeskStats.urgent === 1 ? "" : "s"} awaiting action.
                    </div>
                    <div className="popover-line">
                      <strong>{helpdeskStats.overdue}</strong> ticket
                      {helpdeskStats.overdue === 1 ? "" : "s"} past the {helpdeskStats.slaHours}h SLA.
                    </div>
                    <div className="popover-line">
                      <strong>{maintenanceStats.active}</strong> maintenance job
                      {maintenanceStats.active === 1 ? "" : "s"} scheduled or in progress.
                    </div>
                  </div>
                )}
              </div>

              <Link
                href="/account"
                className="user-profile"
                title="My account"
              >
                <div className="avatar">{initials || "OD"}</div>
                <div className="profile-copy">
                  <div className="profile-name">{adminName}</div>
                  <div className="profile-role">System Administrator</div>
                </div>
              </Link>
              <form action={logoutAction}>
                <button className="icon-button" type="submit" title="Sign out" aria-label="Sign out">
                  <Icon name="logout" />
                </button>
              </form>
            </div>
          </header>

          <div className="content">
            {activePage === "Helpdesk Tickets" ? (
              <HelpdeskDashboard canCreate={false} />
            ) : activePage === "User Management" ? (
              <UserManagement />
            ) : activePage === "Asset Inventory" ? (
              <AssetInventoryDashboard />
            ) : activePage === "Employees" ? (
              <EmployeeDirectoryDashboard />
            ) : activePage === "Maintenance" ? (
              <MaintenanceDashboard />
            ) : activePage === "Reports & Analytics" ? (
              <ReportsDashboard />
            ) : activePage === "Audit History" ? (
              <AuditHistoryDashboard />
            ) : activePage === "Settings" ? (
              <SettingsDashboard />
            ) : activePage === "Dashboard" ? (
              <>
                <section className="od-hero">
                  <HeroNetwork />
                  <div className="od-hero-copy">
                    <div className="eyebrow">ICT COMMAND CENTER / LIVE OPERATIONS</div>
                    <h1 className="od-hero-title">
                      {greeting}, <span>{adminName.split(" ")[0]}</span>
                    </h1>
                    <p className="od-hero-subtitle">
                      A live view of your IT estate, support queue and equipment lifecycle.
                    </p>
                    <div className="od-hero-meta">
                      <span><i className="status-dot" /> All systems operational</span>
                      <span>{today}</span>
                    </div>
                  </div>

                  <div className="od-hero-side">
                    <div className="od-hero-ring">
                      <svg viewBox="0 0 120 120" aria-hidden="true">
                        <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="7" />
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          fill="none"
                          stroke="#4ade80"
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray={`${Math.max(
                            8,
                            (assetStats.total === 0
                              ? 0
                              : (assetStats.assigned + assetStats.available) / assetStats.total) * 314
                          )} 314`}
                          transform="rotate(-90 60 60)"
                        />
                      </svg>
                      <div>
                        <strong>
                          {assetStats.total === 0
                            ? "0%"
                            : `${Math.round(
                                ((assetStats.assigned + assetStats.available) / assetStats.total) * 100
                              )}%`}
                        </strong>
                        <span>Deployable</span>
                      </div>
                    </div>
                    <div className="od-hero-side-copy">
                      <span>Asset readiness</span>
                      <strong>
                        {assetStats.assigned + assetStats.available} of {assetStats.total} units
                      </strong>
                      <small>
                        {assetStats.underMaintenance} in maintenance · {assetStats.defective} defective
                      </small>
                    </div>
                  </div>
                </section>

                <section className="stats-grid">
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(74,222,128,.12)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Total IT Assets</span><span className="stat-icon"><Icon name="assets" size={15} /></span></div>
                    <div className="stat-value">{assetStats.total.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="positive">LIVE</span><span>registered equipment</span><MiniTrend value={assetStats.total} /></div>
                  </div>
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(56,189,248,.12)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Active Tickets</span><span className="stat-icon" style={{ "--icon-color": "#38bdf8", "--icon-bg": "rgba(56,189,248,.1)" } as React.CSSProperties}><Icon name="tickets" size={15} /></span></div>
                    <div className="stat-value">{helpdeskStats.active.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="warning">● {helpdeskStats.urgent} urgent</span><span>{helpdeskStats.overdue} past SLA</span></div>
                  </div>
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(250,204,21,.1)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Available Assets</span><span className="stat-icon" style={{ "--icon-color": "#facc15", "--icon-bg": "rgba(250,204,21,.1)" } as React.CSSProperties}><Icon name="replace" size={15} /></span></div>
                    <div className="stat-value">{assetStats.available.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="positive">READY</span><span>units ready to deploy</span></div>
                  </div>
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(239,68,68,.1)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Under Maintenance</span><span className="stat-icon" style={{ "--icon-color": "#ef4444", "--icon-bg": "rgba(239,68,68,.1)" } as React.CSSProperties}><Icon name="maintenance" size={15} /></span></div>
                    <div className="stat-value">{assetStats.underMaintenance.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="negative">SERVICE</span><span>{maintenanceStats.active} active jobs</span></div>
                  </div>
                </section>

                <section className="dashboard-grid">
                  <div className="glass-card glass-card-inner">
                    <TicketActivityChart activity={ticketActivity} />
                  </div>
                  <div className="glass-card glass-card-inner">
                    <div className="card-heading">
                      <div><h2 className="card-title">Asset Distribution</h2><div className="card-caption">Equipment by current status</div></div>
                    </div>
                    <div className="asset-total">
                      <strong>{assetStats.total.toLocaleString("en-PH")}</strong>
                      <span>Total registered assets</span>
                    </div>
                    <div className="asset-bar">
                      <span style={{ width: assetPercent(assetStats.assigned), background: "#4ade80" }} />
                      <span style={{ width: assetPercent(assetStats.available), background: "#facc15" }} />
                      <span style={{ width: assetPercent(assetStats.underMaintenance), background: "#38bdf8" }} />
                      <span style={{ width: assetPercent(assetStats.defective), background: "#ef4444" }} />
                      <span style={{ width: assetPercent(assetStats.retired), background: "#a78bfa" }} />
                      <span style={{ width: assetPercent(assetStats.disposed), background: "#64748b" }} />
                    </div>
                    <div className="asset-key-list">
                      <div className="asset-key">
                        <span className="asset-key-name"><i className="key-dot" /> Assigned</span>
                        <strong>{assetStats.assigned.toLocaleString("en-PH")} · {assetShare(assetStats.assigned)}%</strong>
                      </div>
                      <div className="asset-key">
                        <span className="asset-key-name"><i className="key-dot yellow" /> Available</span>
                        <strong>{assetStats.available.toLocaleString("en-PH")} · {assetShare(assetStats.available)}%</strong>
                      </div>
                      <div className="asset-key">
                        <span className="asset-key-name"><i className="key-dot blue" /> Maintenance</span>
                        <strong>{assetStats.underMaintenance.toLocaleString("en-PH")} · {assetShare(assetStats.underMaintenance)}%</strong>
                      </div>
                      <div className="asset-key">
                        <span className="asset-key-name"><i className="key-dot red" /> Defective</span>
                        <strong>{assetStats.defective.toLocaleString("en-PH")} · {assetShare(assetStats.defective)}%</strong>
                      </div>
                      <div className="asset-key">
                        <span className="asset-key-name"><i className="key-dot" style={{ background: "#a78bfa" }} /> Retired</span>
                        <strong>{assetStats.retired.toLocaleString("en-PH")} · {assetShare(assetStats.retired)}%</strong>
                      </div>
                      <div className="asset-key">
                        <span className="asset-key-name"><i className="key-dot" style={{ background: "#64748b" }} /> Disposed</span>
                        <strong>{assetStats.disposed.toLocaleString("en-PH")} · {assetShare(assetStats.disposed)}%</strong>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="od-metrics">
                  <div><span>Assigned Assets</span><strong>{assetStats.assigned}</strong></div>
                  <div><span>Active Employees</span><strong>{assetStats.activeEmployees}</strong></div>
                  <div><span>Resolved Tickets</span><strong>{helpdeskStats.resolved}</strong></div>
                  <div><span>Total Tickets</span><strong>{helpdeskStats.total}</strong></div>
                  <div><span>SLA Window</span><strong>{helpdeskStats.slaHours}h</strong></div>
                </section>

                <section className="dashboard-grid equal">
                  <div className="glass-card glass-card-inner">
                    <div className="card-heading">
                      <div><h2 className="card-title">Recent Support Tickets</h2><div className="card-caption">Latest helpdesk requests</div></div>
                      <button className="secondary-button" onClick={() => setActivePage("Helpdesk Tickets")}>View all ↗</button>
                    </div>
                    <div className="table-wrap">
                      <table className="ticket-table">
                        <thead><tr><th>TICKET</th><th>REQUESTER</th><th>PRIORITY</th><th>STATUS</th></tr></thead>
                        <tbody>
                          {filteredTickets.map((ticket) => (
                            <tr key={ticket.id}>
                              <td><div className="ticket-title">{recentTicketLabel(ticket.title, ticket.description)}</div><div className="ticket-id">{ticket.ticketNumber} · {ticket.category ? (ticketCategoryLabels[ticket.category] ?? ticket.category) : "Uncategorized"}{ticket.branch ? ` · ${ticket.branch}` : ""}</div></td>
                              <td>{ticket.requesterName}</td>
                              <td><span className={`priority ${ticketPriorityClasses[ticket.priority] ?? ""}`}>{ticket.priority}</span></td>
                              <td><span className={`status-pill ${ticketStatusClasses[ticket.status] ?? ""}`}>{ticketStatusLabels[ticket.status] ?? ticket.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {filteredTickets.length === 0 && <div className="empty-search">{recentTickets.length === 0 ? "No helpdesk tickets have been created yet." : "No tickets match your search."}</div>}
                    </div>
                  </div>

                  <div className="glass-card glass-card-inner">
                    <div className="card-heading">
                      <div><h2 className="card-title">Recent Activity</h2><div className="card-caption">Audit trail across every module</div></div>
                      <button className="secondary-button" onClick={() => setActivePage("Audit History")}>Activity log ↗</button>
                    </div>
                    <div className="activity-list">
                      {recentActivity.length === 0 ? (
                        <div className="empty-search">No audited activity recorded yet.</div>
                      ) : (
                        recentActivity.map((activity) => (
                          <div className="activity-item" key={activity.id}>
                            <div className="activity-icon"><Icon name={activityIcon[activity.module] ?? "audit"} size={15} /></div>
                            <div className="od-activity-copy">
                              <div className="activity-text">
                                {activity.description ?? activity.action.replaceAll("_", " ").toLowerCase()}
                                <span>{moduleLabel[activity.module] ?? activity.module} · {activity.actorName}</span>
                              </div>
                              <div className="activity-time">{relativeTime(activity.createdAt)}</div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </section>

                <div className="od-footnote">ORBITDESK · ICT SUPPORT &amp; ASSET MANAGEMENT · LIVE WORKSPACE</div>
              </>
            ) : (
              <section className="glass-card module-preview">
                <div>
                  <div className="module-preview-icon"><Icon name="settings" size={24} /></div>
                  <div className="eyebrow">ORBITDESK WORKSPACE</div>
                  <h2>{activePage}</h2>
                  <p>Manage your OrbitDesk workspace from the available modules.</p>
                  <button className="secondary-button" style={{ marginTop: 22 }} onClick={() => setActivePage("Dashboard")}>← Back to Dashboard</button>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>

      <div className="scroll-percent">{scrollPercent}%</div>
      <div className="scroll-progress-track"><div className="scroll-progress-fill" style={{ width: `${scrollPercent}%` }} /></div>
    </div>
  );
}
