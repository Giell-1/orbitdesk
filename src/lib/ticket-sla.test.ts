import { describe, expect, it } from "vitest";
import { isPastSla, slaCutoff } from "./ticket-sla";

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-11-19T12:00:00.000Z").getTime();

describe("slaCutoff", () => {
  it("returns the start of the SLA window", () => {
    expect(slaCutoff(24, NOW).toISOString()).toBe("2026-11-18T12:00:00.000Z");
  });
});

describe("isPastSla", () => {
  it("flags unresolved tickets older than the window", () => {
    const createdAt = new Date(NOW - 25 * HOUR);

    expect(isPastSla({ createdAt, status: "PENDING" }, 24, NOW)).toBe(true);
  });

  it("does not flag tickets inside the window or exactly at the boundary", () => {
    expect(
      isPastSla({ createdAt: new Date(NOW - 23 * HOUR), status: "OPEN" }, 24, NOW)
    ).toBe(false);
    expect(
      isPastSla({ createdAt: new Date(NOW - 24 * HOUR), status: "OPEN" }, 24, NOW)
    ).toBe(false);
  });

  it("never flags resolved or closed tickets", () => {
    const createdAt = new Date(NOW - 100 * HOUR);

    expect(isPastSla({ createdAt, status: "RESOLVED" }, 24, NOW)).toBe(false);
    expect(isPastSla({ createdAt, status: "CLOSED" }, 24, NOW)).toBe(false);
  });
});
