"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import { OrbitLogoMark } from "./orbitdesk-logo";
import ThemeToggle from "./theme-toggle";
import { useTheme } from "./theme-provider";
import { useNow } from "@/lib/use-now";
import {
  adminViewHref,
  pageForView,
  viewForPage,
  type AdminPage,
} from "@/lib/admin-views";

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
  avgResponseHours: number | null;
  slaMetPercent: number | null;
};

function formatHours(hours: number | null) {
  if (hours === null) return "—";
  if (hours < 1) return "<1h";
  return `${Math.round(hours * 10) / 10}h`;
}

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

function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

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
      { label: "Logs", icon: "audit" },
    ],
  },
  {
    section: "System",
    items: [{ label: "Settings", icon: "settings" }],
  },
];

function relativeTime(value: string, now: number | null) {
  const then = new Date(value).getTime();

  if (now === null) {
    return new Date(value).toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
    });
  }

  const diff = Math.max(0, now - then);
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
                <stop offset="0%" stopColor="var(--od-accent)" stopOpacity="0.26" />
                <stop offset="100%" stopColor="var(--od-accent)" stopOpacity="0" />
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
              stroke="var(--od-accent-2)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.75"
              strokeDasharray="5 5"
            />
            <polyline
              points={createdPoints}
              fill="none"
              stroke="var(--od-accent)"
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
                    fill="var(--od-accent)"
                    stroke="var(--od-panel)"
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
              <span><i className="key-dot" style={{ background: "var(--od-accent-2)" }} /> {hoverPoint.resolved} resolved</span>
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
        <span><i className="legend-dot" style={{ background: "var(--od-accent-2)" }} /> Tickets resolved</span>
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
  initialPage,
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
  initialPage: AdminPage;
  greeting: string;
  assetStats: AssetStats;
  helpdeskStats: HelpdeskStats;
  maintenanceStats: MaintenanceStats;
  recentTickets: RecentTicket[];
  recentActivity: RecentActivity[];
  ticketActivity: ActivityPoint[];
}) {
  const searchParams = useSearchParams();
  const activePage = pageForView(
    searchParams.get("view") ?? viewForPage(initialPage)
  );
  const [sidebarHidden, setSidebarHidden] = useState(false);
  // True only while the sidebar is animating its width, when the pill has to
  // follow the item frame by frame instead of gliding to a fixed position.
  const [navTracked, setNavTracked] = useState(false);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const navPillRef = useRef<HTMLSpanElement | null>(null);
  const activeNavRef = useRef<HTMLButtonElement | null>(null);
  const [dragStartX, setDragStartX] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const { theme, applyDefault } = useTheme();
  const now = useNow();
  const animatedTotalAssets = useCountUp(assetStats.total);
  const animatedActiveTickets = useCountUp(helpdeskStats.active);
  const animatedAvailableAssets = useCountUp(assetStats.available);
  const animatedUnderMaintenance = useCountUp(assetStats.underMaintenance);

  useEffect(() => {
    applyDefault(defaultTheme);
  }, [applyDefault, defaultTheme]);

  useEffect(() => {
    if (!profileOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setProfileOpen(false);
      profileButtonRef.current?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  // Keeps the active-item pill aligned with whichever view is on screen.
  // Collapsing/expanding animates the sidebar width while the brand lockup
  // reflows with it, so the item keeps moving frame by frame. The position is
  // written straight to the DOM from a ResizeObserver (after layout, before
  // paint) instead of through React state, which would land a frame late.
  useLayoutEffect(() => {
    const active = activeNavRef.current;
    const sidebar = active?.closest(".sidebar");
    const pill = navPillRef.current;
    if (!active || !sidebar || !pill) {
      navPillRef.current?.removeAttribute("data-ready");
      return;
    }

    const align = () => {
      const itemBox = active.getBoundingClientRect();
      const sidebarBox = sidebar.getBoundingClientRect();
      pill.style.top = `${itemBox.top - sidebarBox.top + sidebar.scrollTop}px`;
      pill.style.height = `${itemBox.height}px`;
    };

    align();
    pill.dataset.ready = "true";

    // The brand lockup sits above the list and re-wraps while the rail width
    // animates, moving every item without resizing them.
    const observer = new ResizeObserver(align);
    observer.observe(sidebar);
    observer.observe(active);
    const brand = sidebar.querySelector(".od-brand");
    if (brand) observer.observe(brand);

    window.addEventListener("resize", align);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", align);
    };
  }, [activePage, sidebarHidden]);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const onStart = (event: TransitionEvent) => {
      if (event.propertyName === "width") setNavTracked(true);
    };
    const onStop = (event: TransitionEvent) => {
      if (event.propertyName === "width") setNavTracked(false);
    };

    sidebar.addEventListener("transitionrun", onStart);
    sidebar.addEventListener("transitionend", onStop);
    sidebar.addEventListener("transitioncancel", onStop);

    return () => {
      sidebar.removeEventListener("transitionrun", onStart);
      sidebar.removeEventListener("transitionend", onStop);
      sidebar.removeEventListener("transitioncancel", onStop);
    };
  }, []);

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
    Logs: "System Ledger",
    Settings: "Configuration",
  };

  const today = now
    ? new Date(now).toLocaleDateString("en-PH", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <div
      className={`app-root od-shell-v2${activePage === "Dashboard" ? " od-admin-shell" : ""}`}
      data-theme={theme}
      onPointerDown={(event) => {
        const onSidebar = (event.target as HTMLElement).closest(".sidebar, .sidebar-edge-handle");
        const nearEdge = event.clientX < 35;
        if (onSidebar || (nearEdge && (sidebarHidden || window.innerWidth <= 900))) {
          setDragStartX(event.clientX);
        }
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
      onPointerLeave={() => setDragStartX(null)}
    >
      {activePage === "Dashboard" && <AmbientNetwork variant="mesh" />}
      <div className="app-shell">
        {mobileOpen && (
          <button
            type="button"
            className="sidebar-scrim"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <aside
          id="od-primary-sidebar"
          ref={sidebarRef}
          className={`sidebar ${sidebarHidden ? "sidebar-hidden" : ""} ${mobileOpen ? "mobile-open" : ""}`}
        >
          <span
            ref={navPillRef}
            className={`od-nav-indicator${navTracked ? " is-tracking" : ""}`}
            aria-hidden="true"
          />
          <div className="od-brand">
            <span className="od-brand-mark"><OrbitLogoMark size={28} /></span>
            <span className="od-brand-copy">
              <strong>OrbitDesk</strong>
              <span>ICT Command Center</span>
            </span>
            <button
              type="button"
              className="od-sidebar-hide"
              aria-label="Hide navigation panel"
              aria-controls="od-primary-sidebar"
              title="Hide navigation"
              onClick={() => {
                if (window.innerWidth > 900) {
                  setSidebarHidden(true);
                } else {
                  setMobileOpen(false);
                }
              }}
            >
              <Icon name="panel" size={16} />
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
                      type="button"
                      ref={activePage === item.label ? activeNavRef : null}
                      title={item.label}
                      aria-label={item.label}
                      data-tip={item.label}
                      className={`nav-item ${activePage === item.label ? "active" : ""}`}
                      aria-current={activePage === item.label ? "page" : undefined}
                      onClick={() => {
                        setMobileOpen(false);
                        if (item.route) {
                          router.push(item.route);
                          return;
                        }
                        router.push(adminViewHref(item.label as AdminPage));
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
              {sidebarHidden && (
                <button
                  type="button"
                  className="icon-button od-panel-toggle"
                  aria-label="Show navigation panel"
                  aria-controls="od-primary-sidebar"
                  title="Show navigation"
                  onClick={() => setSidebarHidden(false)}
                >
                  <Icon name="panel" size={17} />
                </button>
              )}
              <button
                className="icon-button mobile-menu-button"
                aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileOpen}
                aria-controls="od-primary-sidebar"
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                <Icon name={mobileOpen ? "close" : "menu"} />
              </button>
              <div className="od-header-context">
                <div className="od-breadcrumb">
                  OrbitDesk <span>/</span> <b>{pageSubtitle[activePage] ?? activePage}</b>
                </div>
                <h1 className="od-header-title">{activePage}</h1>
              </div>
              {activePage === "Dashboard" ? (
                <div className="search-box">
                  <Icon name="search" size={15} />
                  <input
                    aria-label="Search recent dashboard tickets"
                    placeholder="Search recent dashboard tickets..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
              ) : null}
            </div>

            <div className="topbar-actions">
              <button
                type="button"
                className="od-topbar-icon od-topbar-bell"
                aria-label="Notifications"
                title="Notifications"
                onClick={() =>
                  window.dispatchEvent(new Event("orbitdesk:open-notifications"))
                }
              >
                <Icon name="bell" size={17} />
              </button>

              <ThemeToggle className="od-topbar-theme" />

              <div className="header-popover-wrap od-profile-wrap" ref={profileRef}>
                <button
                  ref={profileButtonRef}
                  type="button"
                  className={`user-profile od-profile-trigger${profileOpen ? " is-open" : ""}`}
                  title="Account menu"
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  aria-controls="od-profile-menu"
                  onClick={() => setProfileOpen(value => !value)}
                >
                  <span className="avatar">{initials || "OD"}</span>
                  <span className="profile-copy">
                    <span className="profile-name">{adminName}</span>
                    <span className="profile-role">System Administrator</span>
                  </span>
                  <span className="od-profile-chevron" aria-hidden="true" />
                </button>

                {profileOpen && (
                  <div
                    id="od-profile-menu"
                    className="popover-panel od-profile-panel"
                    role="menu"
                    aria-label="Account menu"
                  >
                    <div className="od-profile-head">
                      <span className="avatar">{initials || "OD"}</span>
                      <span>
                        <strong>{adminName}</strong>
                        <small>System Administrator</small>
                      </span>
                    </div>

                    <Link
                      href="/account"
                      className="od-popover-item"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                    >
                      <Icon name="users" size={15} />
                      <span>My account</span>
                    </Link>

                    <form action={logoutAction} className="od-profile-signout">
                      <button className="od-popover-item" type="submit" role="menuitem">
                        <Icon name="logout" size={15} />
                        <span>Sign out</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Keyed by the active module so the fade-up replays only on module
              navigation, never on in-page filters, search or dropdowns. */}
          <div className="content" key={activePage}>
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
            ) : activePage === "Logs" ? (
              <AuditHistoryDashboard />
            ) : activePage === "Settings" ? (
              <SettingsDashboard />
            ) : activePage === "Dashboard" ? (
              <>
                <section className="od-hero od-rise" style={{ "--i": 0 } as React.CSSProperties}>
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
                          stroke="#0f9b0f"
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

                <section className="glass-card od-sidebar-signal od-support-load od-rise" style={{ "--i": 0.5 } as React.CSSProperties}>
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
                    <span><b>{helpdeskStats.urgent}</b> Urgent</span>
                    <span><b>{helpdeskStats.overdue}</b> Past SLA</span>
                    <span><b>{maintenanceStats.active}</b> Service</span>
                  </div>
                </section>

                <section className="stats-grid">
                  <div className="glass-card stat-card od-rise" style={{ "--glow": "rgba(16, 185, 129,.16)", "--i": 1 } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Total IT Assets</span><span className="stat-icon"><Icon name="assets" size={15} /></span></div>
                    <div className="stat-value">{animatedTotalAssets.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="positive">LIVE</span><span>registered equipment</span><MiniTrend value={assetStats.total} /></div>
                  </div>
                  <div className="glass-card stat-card od-rise" style={{ "--glow": "rgba(56,189,248,.12)", "--i": 2 } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Active Tickets</span><span className="stat-icon" style={{ "--icon-color": "#38bdf8", "--icon-bg": "rgba(56,189,248,.1)" } as React.CSSProperties}><Icon name="tickets" size={15} /></span></div>
                    <div className="stat-value">{animatedActiveTickets.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="warning">● {helpdeskStats.urgent} urgent</span><span>{helpdeskStats.overdue} past SLA</span></div>
                  </div>
                  <div className="glass-card stat-card od-rise" style={{ "--glow": "rgba(250,204,21,.1)", "--i": 3 } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Available Assets</span><span className="stat-icon" style={{ "--icon-color": "#facc15", "--icon-bg": "rgba(250,204,21,.1)" } as React.CSSProperties}><Icon name="replace" size={15} /></span></div>
                    <div className="stat-value">{animatedAvailableAssets.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="positive">READY</span><span>units ready to deploy</span></div>
                  </div>
                  <div className="glass-card stat-card od-rise" style={{ "--glow": "rgba(239,68,68,.1)", "--i": 4 } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Under Maintenance</span><span className="stat-icon" style={{ "--icon-color": "#ef4444", "--icon-bg": "rgba(239,68,68,.1)" } as React.CSSProperties}><Icon name="maintenance" size={15} /></span></div>
                    <div className="stat-value">{animatedUnderMaintenance.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="negative">SERVICE</span><span>{maintenanceStats.active} active jobs</span></div>
                  </div>
                </section>

                <section
                  className="od-quick-actions od-rise"
                  style={{ "--i": 5 } as React.CSSProperties}
                  aria-label="Quick actions"
                >
                  <div className="od-qa-copy">
                    <span className="od-qa-eyebrow">Quick actions</span>
                    <strong>Jump straight into a workflow</strong>
                  </div>
                  <div className="od-qa-grid">
                    <button
                      type="button"
                      className="od-qa-item"
                      onClick={() => router.push(adminViewHref("Helpdesk Tickets"))}
                    >
                      <span className="od-qa-icon"><Icon name="tickets" size={16} /></span>
                      <span>
                        <strong>Review tickets</strong>
                        <small>{helpdeskStats.active} active in the queue</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="od-qa-item"
                      onClick={() => router.push("/assets")}
                    >
                      <span className="od-qa-icon"><Icon name="plus" size={16} /></span>
                      <span>
                        <strong>Register asset</strong>
                        <small>{assetStats.available} ready to deploy</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="od-qa-item"
                      onClick={() => router.push(adminViewHref("Maintenance"))}
                    >
                      <span className="od-qa-icon"><Icon name="maintenance" size={16} /></span>
                      <span>
                        <strong>Maintenance</strong>
                        <small>{maintenanceStats.active} active jobs</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="od-qa-item"
                      onClick={() => router.push(adminViewHref("Reports & Analytics"))}
                    >
                      <span className="od-qa-icon"><Icon name="reports" size={16} /></span>
                      <span>
                        <strong>Reports</strong>
                        <small>SLA {helpdeskStats.slaMetPercent === null ? "—" : `${helpdeskStats.slaMetPercent}%`}</small>
                      </span>
                    </button>
                  </div>
                </section>

                <section className="dashboard-grid od-rise" style={{ "--i": 6 } as React.CSSProperties}>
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
                      <span style={{ width: assetPercent(assetStats.assigned), background: "#0f9b0f" }} />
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

                <section className="od-metrics od-rise" style={{ "--i": 7 } as React.CSSProperties}>
                  <div><span>Assigned Assets</span><strong>{assetStats.assigned}</strong></div>
                  <div><span>Active Employees</span><strong>{assetStats.activeEmployees}</strong></div>
                  <div><span>Resolved Tickets</span><strong>{helpdeskStats.resolved}</strong></div>
                  <div><span>Total Tickets</span><strong>{helpdeskStats.total}</strong></div>
                  <div><span>SLA Window</span><strong>{helpdeskStats.slaHours}h</strong></div>
                  <div><span>Avg First Response</span><strong>{formatHours(helpdeskStats.avgResponseHours)}</strong></div>
                  <div><span>SLA Met</span><strong>{helpdeskStats.slaMetPercent === null ? "—" : `${helpdeskStats.slaMetPercent}%`}</strong></div>
                </section>

                <section className="dashboard-grid equal od-rise" style={{ "--i": 8 } as React.CSSProperties}>
                  <div className="glass-card glass-card-inner">
                    <div className="card-heading">
                      <div><h2 className="card-title">Recent Support Tickets</h2><div className="card-caption">Latest helpdesk requests</div></div>
                      <button className="secondary-button" onClick={() => router.push(adminViewHref("Helpdesk Tickets"))}>View all ↗</button>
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
                      <button className="secondary-button" onClick={() => router.push(adminViewHref("Logs"))}>Activity log ↗</button>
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
                              <div className="activity-time">{relativeTime(activity.createdAt, now)}</div>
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
                  <button className="secondary-button" style={{ marginTop: 22 }} onClick={() => router.push(adminViewHref("Dashboard"))}>← Back to Dashboard</button>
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
