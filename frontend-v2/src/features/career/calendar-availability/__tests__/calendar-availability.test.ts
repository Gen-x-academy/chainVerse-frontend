import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarAvailabilityApi } from "../api";
import {
  isAllowedAuthorizationUrl,
  validateDateRange,
  type CalendarProvider,
} from "../calendar-availability";
import { apiClient } from "@/src/lib/api-client";

describe("private calendar availability", () => {
  afterEach(() => vi.restoreAllMocks());

  it("allows only HTTPS authorization URLs from the selected provider", () => {
    expect(isAllowedAuthorizationUrl("google", "https://accounts.google.com/o/oauth2/v2/auth")).toBe(true);
    expect(isAllowedAuthorizationUrl("microsoft", "https://login.microsoftonline.com/common/oauth2/v2.0/authorize")).toBe(true);
    expect(isAllowedAuthorizationUrl("google", "https://evil.example/authorize")).toBe(false);
    expect(isAllowedAuthorizationUrl("microsoft", "http://login.microsoftonline.com/authorize")).toBe(false);
  });

  it("rejects invalid availability date ranges", () => {
    expect(validateDateRange("2026-12-20", "2026-12-21")).toEqual([]);
    expect(validateDateRange("2026-12-21", "2026-12-21")).toContain("The end date must be after the start date.");
  });

  it("sends the availability-only scope and retains no event metadata", async () => {
    const post = vi.spyOn(apiClient, "post").mockImplementation(async (path) => {
      if (path === "/career/calendar/connections/authorize") {
        return { authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth" };
      }
      return {
        connectionId: "connection-1",
        windows: [{
          startsAt: "2026-12-20T10:00:00Z",
          endsAt: "2026-12-20T11:00:00Z",
          busy: true,
          title: "Private event",
          attendees: ["someone@example.com"],
          description: "private",
        }, {
          startsAt: "2026-12-20T11:00:00Z",
          endsAt: "2026-12-20T12:00:00Z",
          busy: false,
          summary: "Should not be retained",
        }],
      };
    });
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({
      items: [{
        id: "connection-1",
        provider: "google",
        status: "active",
        scopes: ["availability:read"],
        version: 1,
        connectedAt: "2026-12-18T10:00:00Z",
        accessToken: "secret",
      }],
    });

    const connections = await calendarAvailabilityApi.listConnections();
    expect(connections[0]).not.toHaveProperty("accessToken");

    const provider: CalendarProvider = "google";
    await calendarAvailabilityApi.connect(provider, "intent-1");
    expect(post).toHaveBeenNthCalledWith(
      1,
      "/career/calendar/connections/authorize",
      { provider, scopes: ["availability:read"] },
      { idempotencyKey: "intent-1" },
    );

    const availability = await calendarAvailabilityApi.importAvailability(
      {
        id: "connection-1",
        provider,
        status: "active",
        scopes: ["availability:read"],
        version: 1,
        connectedAt: "2026-12-18T10:00:00Z",
      },
      "2026-12-20",
      "2026-12-21",
      "import-1",
    );
    expect(availability).toEqual({
      connectionId: "connection-1",
      windows: [
        { startsAt: "2026-12-20T10:00:00Z", endsAt: "2026-12-20T11:00:00Z", busy: true },
        { startsAt: "2026-12-20T11:00:00Z", endsAt: "2026-12-20T12:00:00Z", busy: false },
      ],
    });
    expect(availability.windows[0]).not.toHaveProperty("title");
    expect(post).toHaveBeenNthCalledWith(
      2,
      "/career/calendar/connections/connection-1/availability",
      { from: "2026-12-20", to: "2026-12-21", fields: ["startsAt", "endsAt", "busy"] },
      { idempotencyKey: "import-1", expectedVersion: 1 },
    );
    expect(get).toHaveBeenCalled();
  });

  it("rejects connections with calendar permissions beyond free/busy", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue({
      items: [{
        id: "connection-1",
        provider: "google",
        status: "active",
        scopes: ["availability:read", "calendar.events.read"],
        version: 1,
        connectedAt: "2026-12-18T10:00:00Z",
      }],
    });

    await expect(calendarAvailabilityApi.listConnections()).rejects.toThrow(
      "The calendar connection must have only the availability-only scope.",
    );
  });
});
