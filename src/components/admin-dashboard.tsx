"use client";

import Image from "next/image";
import { logoutAction } from "@/lib/auth-actions";
import UserManagement from "./user-management";
import EmployeeDirectoryDashboard from "./employee-directory-dashboard";
import AssetInventoryDashboard from "./asset-inventory-dashboard";
import HelpdeskDashboard from "./helpdesk-dashboard";
import MaintenanceDashboard from "./maintenance-dashboard";
import ReportsDashboard from "./reports-dashboard";
import AuditHistoryDashboard from "./audit-history-dashboard";
import SettingsDashboard from "./settings-dashboard";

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
  RESOLVED: "Resolved / Closed",
  OPEN: "Pending",
  ASSIGNED: "In Progress",
  CLOSED: "Resolved / Closed",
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
  URGENT: "priority-high",
};

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

const navigation = [
  { label: "Dashboard", icon: "◫" },
  { label: "Helpdesk Tickets", icon: "▤", badge: "8" },
  { label: "Asset Inventory", icon: "◈" },
  { label: "Assignments & Transfers", icon: "⇄" },
  { label: "Maintenance", icon: "⚙" },
  { label: "Employees", icon: "♙" },
  { label: "User Management", icon: "♙", badge: "ADMIN" },
  { label: "Reports & Analytics", icon: "▥" },
  { label: "Audit History", icon: "◷" },
  { label: "Settings", icon: "⚙" },
];

const activities = [
  { icon: "＋", text: "New support ticket submitted", detail: "Maria Santos · Network issue", time: "10 minutes ago" },
  { icon: "◈", text: "Asset assignment updated", detail: "Dell Latitude 5420 · IT Department", time: "35 minutes ago" },
  { icon: "✓", text: "Ticket successfully resolved", detail: "TKT-1045 · Computer performance", time: "1 hour ago" },
  { icon: "⚙", text: "Maintenance scheduled", detail: "Printer preventive maintenance", time: "2 hours ago" },
];

function TrendChart() {
  const [range, setRange] = useState("7 Days");

  const points =
    range === "7 Days"
      ? "0,132 75,110 150,119 225,70 300,91 375,48 450,65 525,25 600,39"
      : range === "30 Days"
        ? "0,118 75,89 150,105 225,62 300,78 375,44 450,58 525,32 600,20"
        : "0,145 75,120 150,95 225,110 300,65 375,75 450,42 525,55 600,18";

  return (
    <>
      <div className="card-heading">
        <div>
          <h2 className="card-title">Support Ticket Trends</h2>
          <div className="card-caption">Ticket activity overview</div>
        </div>
        <div className="range-switch">
          {["7 Days", "30 Days", "90 Days"].map((item) => (
            <button
              key={item}
              className={`range-button ${range === item ? "selected" : ""}`}
              onClick={() => setRange(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="chart-wrap">
        <svg viewBox="0 0 600 190" role="img" aria-label={`Sample ticket trend for ${range}`}>
          {[35, 80, 125, 170].map((y) => (
            <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="currentColor" opacity=".10" strokeDasharray="4 6" />
          ))}
          <defs>
            <linearGradient id="ticketFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" stopOpacity=".25" />
              <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,180 ${points} 600,180`} fill="url(#ticketFill)" />
          <polyline points={points} fill="none" stroke="#4ade80" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {points.split(" ").map((point, index) => {
            const [cx, cy] = point.split(",");
            return <circle key={index} cx={cx} cy={cy} r="4" fill="#4ade80" stroke="#12251a" strokeWidth="2" />;
          })}
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, index) => (
            <text key={day} x={index * 100} y="188" fill="currentColor" opacity=".55" fontSize="10">
              {day}
            </text>
          ))}
        </svg>
      </div>
      <div className="chart-legend">
        <span><i className="legend-dot" /> Tickets received</span>
        <span><i className="legend-dot yellow" /> Resolved tickets</span>
      </div>
    </>
  );
}

export default function AdminDashboard({
  adminName,
  defaultTheme,
  assetStats,
  helpdeskStats,
  maintenanceStats,
  recentTickets,
}: {
  adminName: string;
  defaultTheme: "dark" | "light";
  assetStats: AssetStats;
  helpdeskStats: HelpdeskStats;
  maintenanceStats: MaintenanceStats;
  recentTickets: RecentTicket[];
}) {
  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [dragStartX, setDragStartX] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const router = useRouter();
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return defaultTheme;
    const savedTheme = window.localStorage.getItem("orbitdesk-theme");
    return savedTheme === "dark" || savedTheme === "light" ? savedTheme : defaultTheme;
  });

  const assetPercent = (value: number) =>
    assetStats.total === 0
      ? "0%"
      : `${(value / assetStats.total) * 100}%`;

  const assetShare = (value: number) =>
    assetStats.total === 0
      ? "0.0"
      : ((value / assetStats.total) * 100).toFixed(1);
  useEffect(() => {
    window.localStorage.setItem("orbitdesk-theme", theme);
  }, [theme]);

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

  const moduleDescriptions: Record<string, string> = {
    "Helpdesk Tickets": "Create, assign, track, and resolve employee IT support requests.",
    "User Management": "Approve accounts and manage independent module permissions.",
    "Asset Inventory": "Register organizational equipment, track assignments, and manage asset records.",
    Maintenance: "Schedule preventive maintenance and record equipment repairs.",
    Employees: "Manage employee profiles, departments, and assigned equipment.",
    "Reports & Analytics": "Review ICT performance, inventory reports, and operational statistics.",
    "Audit History": "Review important user activities and system record changes.",
    Settings: "Configure organization details, categories, accounts, and system preferences.",
  };

  return (
    <div
      className="app-root"
      data-theme={theme}
      onPointerDown={(event) => {
        if (event.clientX < 285) setDragStartX(event.clientX);
      }}
      onPointerMove={(event) => {
        const target = event.target instanceof HTMLElement
          ? event.target.closest<HTMLElement>(
              ".nav-item, .glass-card, .stat-card, .ticket-card"
            )
          : null;

        if (!target) return;

        const rect = target.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        target.style.setProperty("--pointer-x", `${x}px`);
        target.style.setProperty("--pointer-y", `${y}px`);

        if (
          target.matches(".glass-card, .stat-card, .ticket-card") &&
          rect.width > 0 &&
          rect.height > 0
        ) {
          const tiltX = ((y / rect.height) - 0.5) * -3;
          const tiltY = ((x / rect.width) - 0.5) * 3;

          target.style.setProperty("--tilt-x", `${tiltX}deg`);
          target.style.setProperty("--tilt-y", `${tiltY}deg`);
        }
      }}
      onPointerUp={(event) => {
        if (dragStartX === null) return;
        const distance = event.clientX - dragStartX;

        if (window.innerWidth > 800) {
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
      <div className="app-shell">
        {sidebarHidden && (
          <button
            className="sidebar-edge-handle"
            aria-label="Show sidebar"
            onClick={() => setSidebarHidden(false)}
            title="Show navigation"
          >›</button>
        )}
        <aside className={`sidebar ${sidebarHidden ? "sidebar-hidden" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
          <div className="brand">
            <Image
              src="/orbitdesk-logo.png"
              alt="ICT OrbitDesk official logo"
              width={845}
              height={520}
              priority
              className="brand-logo"
            />
          </div>

          <button
            type="button"
            className="sidebar-hide-button"
            aria-label="Hide navigation"
            title="Collapse navigation panel"
            onClick={() => {
              if (window.innerWidth > 800) {
                setSidebarHidden(true);
              } else {
                setMobileOpen(false);
              }
            }}
          >
            <span className="sidebar-hide-symbol" aria-hidden="true">
              <span className="sidebar-symbol-rail" />
              <span className="sidebar-symbol-panel" />
              <span className="sidebar-symbol-arrow">‹</span>
            </span>
            <span className="sidebar-hide-copy">
              <strong>Hide navigation</strong>
              <small>Expand your workspace</small>
            </span>
            <span className="sidebar-hide-action">HIDE <span>↗</span></span>
          </button>

          <div className="nav-section">WORKSPACE</div>
          <nav className="nav-list" aria-label="Main navigation">
            {navigation.map((item) => {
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
                    if (item.label === "Assignments & Transfers") {
                      router.push("/assignments");
                      return;
                    }
                    setActivePage(item.label);
                    setMobileOpen(false);
                  }}
                >
                  <span style={{ width: 19, textAlign: "center", fontSize: 17 }}>{item.icon}</span>
                  <span className="nav-label">{item.label}</span>
                  {badge !== null && (
                    <span className="nav-badge">{badge}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sidebar-spacer" />
          <div className="sidebar-status"><i className="status-dot" /><span>Workspace active · Demo mode</span></div>
          <div className="sidebar-footer">ORBITDESK v0.1.0 · LOCAL</div>
        </aside>

        <main className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <button
                className="icon-button mobile-menu-button"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(!mobileOpen)}
              >☰</button>
                            <div className="search-box">
                <span>⌕</span>
                <input
                  aria-label="Search recent tickets"
                  placeholder="Search recent tickets..."
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setActivePage("Dashboard");
                  }}
                />
                <span style={{ fontSize: 9, whiteSpace: "nowrap" }}>⌘ K</span>
              </div>
            </div>

            <div className="topbar-actions">
              <div className="theme-mode-switch" role="group" aria-label="Appearance mode">
                <button
                  type="button"
                  className={`theme-mode-button ${theme === "dark" ? "active" : ""}`}
                  aria-pressed={theme === "dark"}
                  onClick={() => setTheme("dark")}
                  title="Dark mode"
                >
                  <span>◐</span><small>Dark</small>
                </button>
                <button
                  type="button"
                  className={`theme-mode-button ${theme === "light" ? "active" : ""}`}
                  aria-pressed={theme === "light"}
                  onClick={() => setTheme("light")}
                  title="Light mode"
                >
                  <span>☀</span><small>Light</small>
                </button>
                

              </div>

              <div className="header-popover-wrap">
                <button
                  className="icon-button"
                  aria-label="Notifications"
                  onClick={() => setShowNotifications(!showNotifications)}
                >♧</button>
                {showNotifications && (
                  <div className="popover-panel">
                    <div className="popover-title">Notifications</div>
                    <div className="popover-line">3 open tickets need attention.</div>
                    <div className="popover-line">Preventive maintenance is coming up.</div>
                    <div className="popover-line">You are viewing the local demo workspace.</div>
                  </div>
                )}
              </div>

              <div className="user-profile">
                <div className="avatar">OD</div>
                <div className="profile-copy">
                  <div className="profile-name">{adminName}</div>
                  <div className="profile-role">System Administrator</div>
                </div>
              </div>
              <form action={logoutAction}>
                <button className="icon-button" type="submit" title="Sign out" aria-label="Sign out">↪</button>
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
                <div className="page-heading-row">
                  <div>
                    <div className="eyebrow">OVERVIEW / COMMAND CENTER</div>
                    <h1 className="page-title">Good morning, Administrator <span style={{ color: "#4ade80" }}>✦</span></h1>
                    <p className="page-subtitle">Here&apos;s what&apos;s happening across your IT operations today.</p>
                  </div>

                </div>

                <div className="demo-notice">
                  <span style={{ color: "#4ade80" }}>ⓘ</span>
                  <span>
                    <strong>Live data:</strong> Asset, employee and helpdesk
                    ticket figures are retrieved from your database.
                  </span>
                </div>

                <section className="stats-grid">
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(74,222,128,.12)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Total IT Assets</span><span className="stat-icon">◈</span></div>
                    <div className="stat-value">{assetStats.total.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="positive">LIVE</span><span>registered equipment</span></div>
                  </div>
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(125,211,252,.12)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Active Tickets</span><span className="stat-icon" style={{ "--icon-color": "#7dd3fc", "--icon-bg": "rgba(125,211,252,.1)" } as React.CSSProperties}>▤</span></div>
                    <div className="stat-value">{helpdeskStats.active.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="warning">● {helpdeskStats.urgent} urgent</span><span>{helpdeskStats.overdue} past SLA</span></div>
                  </div>
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(250,204,21,.12)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Active Employees</span><span className="stat-icon" style={{ "--icon-color": "#facc15", "--icon-bg": "rgba(250,204,21,.1)" } as React.CSSProperties}>♙</span></div>
                    <div className="stat-value">{assetStats.activeEmployees.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="positive">LIVE</span><span>active employee profiles</span></div>
                  </div>
                  <div className="glass-card stat-card" style={{ "--glow": "rgba(251,100,100,.10)" } as React.CSSProperties}>
                    <div className="stat-top"><span className="stat-label">Under Maintenance</span><span className="stat-icon" style={{ "--icon-color": "#fb6464", "--icon-bg": "rgba(251,100,100,.1)" } as React.CSSProperties}>⚙</span></div>
                    <div className="stat-value">{assetStats.underMaintenance.toLocaleString("en-PH")}</div>
                    <div className="stat-foot"><span className="negative">LIVE</span><span>units under maintenance</span></div>
                  </div>
                </section>

                <section className="dashboard-grid">
                  <div className="glass-card glass-card-inner">
                    <TrendChart />
                  </div>
                  <div className="glass-card glass-card-inner">
                    <div className="card-heading">
                      <div><h2 className="card-title">Asset Distribution</h2><div className="card-caption">Equipment by current status</div></div>
                      <span style={{ color: "var(--muted)", fontSize: 17 }}>···</span>
                    </div>
                    <div className="asset-total">
                      <strong>{assetStats.total.toLocaleString("en-PH")}</strong>
                      <span>Total registered assets</span>
                    </div>
                    <div className="asset-bar">
                      <span style={{ width: assetPercent(assetStats.assigned), background: "#4ade80" }} />
                      <span style={{ width: assetPercent(assetStats.available), background: "#facc15" }} />
                      <span style={{ width: assetPercent(assetStats.underMaintenance), background: "#7dd3fc" }} />
                      <span style={{ width: assetPercent(assetStats.defective), background: "#fb6464" }} />
                      <span style={{ width: assetPercent(assetStats.retired), background: "#a78bfa" }} />
                      <span style={{ width: assetPercent(assetStats.disposed), background: "#94a3b8" }} />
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
                        <span className="asset-key-name"><i className="key-dot" style={{ background: "#94a3b8" }} /> Disposed</span>
                        <strong>{assetStats.disposed.toLocaleString("en-PH")} · {assetShare(assetStats.disposed)}%</strong>
                      </div>
                    </div>
                  </div>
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
                      <div><h2 className="card-title">Recent Activities</h2><div className="card-caption">Latest system updates</div></div>
                      <button className="secondary-button" onClick={() => setActivePage("Audit History")}>Activity log ↗</button>
                    </div>
                    <div className="activity-list">
                      {activities.map((activity, index) => (
                        <div className="activity-item" key={index}>
                          <div className="activity-icon">{activity.icon}</div>
                          <div><div className="activity-text">{activity.text}<br /><span>{activity.detail}</span></div><div className="activity-time">{activity.time}</div></div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                <div style={{ color: "var(--muted)", fontSize: 9, textAlign: "center", padding: "18px 0 5px" }}>
                  ORBITDESK · ICT SUPPORT & ASSET MANAGEMENT · LOCAL PREVIEW
                </div>
              </>
            ) : (
              <section className="glass-card module-preview">
                <div>
                  <div className="module-preview-icon"><span style={{ fontSize: 25 }}>{navigation.find((item) => item.label === activePage)?.icon}</span></div>
                  <div className="eyebrow">ORBITDESK WORKSPACE</div>
                  <h2>{activePage}</h2>
                  <p>{moduleDescriptions[activePage] || "Manage your OrbitDesk workspace."}</p>
                  <p style={{ marginTop: 13 }}>This module is planned for a future development phase. The dashboard is our first UI milestone.</p>
                  <button className="secondary-button" style={{ marginTop: 22 }} onClick={() => setActivePage("Dashboard")}>← Back to Dashboard</button>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>

      <div className="scroll-percent">{scrollPercent}% SCROLLED</div>
      <div className="scroll-progress-track"><div className="scroll-progress-fill" style={{ width: `${scrollPercent}%` }} /></div>
    </div>
  );
}
