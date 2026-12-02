export const ADMIN_VIEWS = {
  dashboard: "Dashboard",
  helpdesk: "Helpdesk Tickets",
  assets: "Asset Inventory",
  maintenance: "Maintenance",
  employees: "Employees",
  users: "User Management",
  reports: "Reports & Analytics",
  audit: "Logs",
  settings: "Settings",
} as const;

export type AdminViewSlug = keyof typeof ADMIN_VIEWS;
export type AdminPage = (typeof ADMIN_VIEWS)[AdminViewSlug];

const SLUG_BY_PAGE = Object.fromEntries(
  Object.entries(ADMIN_VIEWS).map(([slug, page]) => [page, slug])
) as Record<AdminPage, AdminViewSlug>;

export function isAdminViewSlug(value: string | undefined): value is AdminViewSlug {
  return Boolean(value && value in ADMIN_VIEWS);
}

export function pageForView(value: string | undefined): AdminPage {
  return isAdminViewSlug(value) ? ADMIN_VIEWS[value] : ADMIN_VIEWS.dashboard;
}

export function viewForPage(page: AdminPage): AdminViewSlug {
  return SLUG_BY_PAGE[page];
}

export function adminViewHref(page: AdminPage): string {
  const slug = viewForPage(page);
  return slug === "dashboard" ? "/" : `/?view=${slug}`;
}
