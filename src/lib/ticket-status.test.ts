import { describe, expect, it } from "vitest";
import { nextResolutionTimestamps } from "./ticket-status";

const NOW = new Date("2026-11-19T12:00:00.000Z");
const EARLIER = new Date("2026-11-18T09:00:00.000Z");

describe("nextResolutionTimestamps", () => {
  it("stamps resolution when an active ticket is resolved", () => {
    expect(
      nextResolutionTimestamps({
        status: "RESOLVED",
        previousStatus: "IN_PROGRESS",
        previousResolvedAt: null,
        now: NOW,
      })
    ).toEqual({ resolvedAt: NOW, closedAt: null });
  });

  it("treats closing the same as resolving", () => {
    expect(
      nextResolutionTimestamps({
        status: "CLOSED",
        previousStatus: "PENDING",
        previousResolvedAt: null,
        now: NOW,
      }).resolvedAt
    ).toBe(NOW);
  });

  it("keeps the original resolution time when saving a resolved ticket", () => {
    expect(
      nextResolutionTimestamps({
        status: "RESOLVED",
        previousStatus: "RESOLVED",
        previousResolvedAt: EARLIER,
        now: NOW,
      }).resolvedAt
    ).toBe(EARLIER);
  });

  it("clears resolution when a ticket is reopened", () => {
    expect(
      nextResolutionTimestamps({
        status: "IN_PROGRESS",
        previousStatus: "RESOLVED",
        previousResolvedAt: EARLIER,
        now: NOW,
      })
    ).toEqual({ resolvedAt: null, closedAt: null });
  });
});
