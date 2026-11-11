// Branch options available to helpdesk ticket requesters.
export const TICKET_BRANCHES = [
  "Head Office",
  "Malaybalay Branch Office",
  "Aglayan Branch Office",
  "Valencia Branch Office",
  "Maramag Branch Office",
  "Kibawe Branch Office",
  "Kisolon Branch Office",
  "Manolo Branch Office",
  "BUGEMCO MART",
  "BUGEMCO CAC",
  "BUGEMCO Learning Center",
  "BUGEMCO Commercial Center",
] as const;

export type TicketBranch = (typeof TICKET_BRANCHES)[number];
