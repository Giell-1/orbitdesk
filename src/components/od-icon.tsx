import type { SVGProps } from "react";

type IconName =
  | "dashboard"
  | "tickets"
  | "assets"
  | "transfer"
  | "replace"
  | "maintenance"
  | "employees"
  | "users"
  | "reports"
  | "audit"
  | "settings"
  | "search"
  | "bell"
  | "menu"
  | "panel"
  | "chevronLeft"
  | "logout"
  | "sun"
  | "moon"
  | "orbit"
  | "close"
  | "refresh"
  | "download"
  | "plus"
  | "mail"
  | "lock";

const paths: Record<IconName, React.ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="4.5" rx="2" />
      <rect x="13.5" y="10.5" width="7.5" height="10.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
    </>
  ),
  tickets: (
    <>
      <path d="M3 8.5V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2.5a2.6 2.6 0 0 0 0 5.2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2.3a2.6 2.6 0 0 0 0-5.2Z" />
      <path d="M14 4v3M14 10.5v3M14 17v3" strokeDasharray="1 2.4" />
    </>
  ),
  assets: (
    <>
      <rect x="2.5" y="4" width="19" height="12.5" rx="2.5" />
      <path d="M8.5 20.5h7M12 16.5v4" />
      <path d="M6.5 8h4M6.5 11h7" opacity=".55" />
    </>
  ),
  transfer: (
    <>
      <path d="M4 7.5h13l-3-3M20 16.5H7l3 3" />
    </>
  ),
  replace: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 6.3" />
      <path d="M20 5.5V11h-5.5" />
    </>
  ),
  maintenance: (
    <>
      <path d="M14.7 6.3a4 4 0 0 0 5 5l-9.2 9.2a2.4 2.4 0 0 1-3.4-3.4Z" />
      <path d="M6.5 4.5 4 7l3 3 2.5-2.5Z" opacity=".6" />
    </>
  ),
  employees: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.8M17.5 14.4A5.5 5.5 0 0 1 21 20" opacity=".65" />
    </>
  ),
  users: (
    <>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M12 2.5v1M4 8H2.6M21.4 8H20" opacity=".55" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-6M22 20H2" />
    </>
  ),
  audit: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  settings: (
    <>
      <path d="M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h9M17 17.5h3" />
      <circle cx="15" cy="6.5" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="15" cy="17.5" r="2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  bell: (
    <>
      <path d="M18 15.5V11a6 6 0 1 0-12 0v4.5L4.5 18h15Z" />
      <path d="M10 21h4" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9.5 4v16" />
      <path d="m16 9.5-2.5 2.5 2.5 2.5" opacity=".7" />
    </>
  ),
  chevronLeft: <path d="m14 6-6 6 6 6" />,
  logout: (
    <>
      <path d="M14.5 4.5H6a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h8.5" />
      <path d="M17 15.5 20.5 12 17 8.5M9.5 12h11" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
  orbit: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <ellipse cx="12" cy="12" rx="9.2" ry="4.4" transform="rotate(-28 12 12)" />
      <circle cx="19.2" cy="6.4" r="1.4" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 6.3" />
      <path d="M20 5.5V11h-5.5" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5" />
      <path d="M4 19.5h16" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m3.5 7 8.5 6 8.5-6" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10" width="15" height="10" rx="2.5" />
      <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
    </>
  ),
};

export default function Icon({
  name,
  size = 18,
  ...props
}: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
