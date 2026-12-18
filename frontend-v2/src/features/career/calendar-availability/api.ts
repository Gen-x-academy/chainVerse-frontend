import { apiClient } from "@/src/lib/api-client";
import {
  AVAILABILITY_SCOPE,
  isAllowedAuthorizationUrl,
  isCalendarProvider,
  type AvailabilityWindow,
  type CalendarAvailability,
  type CalendarConnection,
  type CalendarProvider,
} from "./calendar-availability";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("The calendar service returned an invalid response.");
  }
  return value;
}

function parseConnection(value: unknown): CalendarConnection {
  if (!isObject(value)) throw new Error("The calendar service returned an invalid connection.");
  const id = requiredString(value, "id");
  const providerValue = requiredString(value, "provider");
  if (!isCalendarProvider(providerValue)) throw new Error("The calendar service returned an unsupported provider.");

  const status = value.status;
  if (status !== "active" && status !== "revoked" && status !== "needs-reconnect") {
    throw new Error("The calendar service returned an invalid connection status.");
  }
  if (
    !Array.isArray(value.scopes) ||
    value.scopes.length !== 1 ||
    value.scopes[0] !== AVAILABILITY_SCOPE
  ) {
    throw new Error("The calendar connection must have only the availability-only scope.");
  }
  if (typeof value.version !== "number" || !Number.isInteger(value.version) || value.version < 0) {
    throw new Error("The calendar service returned an invalid connection version.");
  }
  const connectedAt = requiredString(value, "connectedAt");
  if (!Number.isFinite(Date.parse(connectedAt))) {
    throw new Error("The calendar service returned an invalid connection date.");
  }

  const lastImportedAt = value.lastImportedAt;
  if (
    lastImportedAt !== undefined &&
    (typeof lastImportedAt !== "string" || !Number.isFinite(Date.parse(lastImportedAt)))
  ) {
    throw new Error("The calendar service returned an invalid import date.");
  }

  return {
    id,
    provider: providerValue,
    status,
    scopes: [AVAILABILITY_SCOPE],
    version: value.version,
    connectedAt,
    ...(typeof lastImportedAt === "string" ? { lastImportedAt } : {}),
  };
}

function parseConnections(value: unknown): CalendarConnection[] {
  if (!isObject(value) || !Array.isArray(value.items)) {
    throw new Error("The calendar service returned an invalid connection list.");
  }
  return value.items.map(parseConnection);
}

function parseAvailability(value: unknown, expectedConnectionId: string): CalendarAvailability {
  if (!isObject(value) || value.connectionId !== expectedConnectionId || !Array.isArray(value.windows)) {
    throw new Error("The calendar service returned invalid availability.");
  }
  const windows: AvailabilityWindow[] = value.windows.map((item) => {
    if (!isObject(item)) throw new Error("The calendar service returned an invalid busy window.");
    const startsAt = requiredString(item, "startsAt");
    const endsAt = requiredString(item, "endsAt");
    const start = Date.parse(startsAt);
    const end = Date.parse(endsAt);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || typeof item.busy !== "boolean") {
      throw new Error("The calendar service returned an invalid busy window.");
    }
    return { startsAt, endsAt, busy: item.busy };
  });
  return { connectionId: expectedConnectionId, windows };
}

function parseAuthorizationUrl(value: unknown, provider: CalendarProvider): string {
  if (!isObject(value) || typeof value.authorizationUrl !== "string") {
    throw new Error("The calendar service did not return an authorization link.");
  }
  const url = value.authorizationUrl;
  if (!isAllowedAuthorizationUrl(provider, url)) {
    throw new Error("The calendar service returned an untrusted authorization link.");
  }
  return url;
}

export const calendarAvailabilityApi = {
  listConnections: async (): Promise<CalendarConnection[]> =>
    parseConnections(await apiClient.get<unknown>("/career/calendar/connections", { cache: "no-store" })),

  connect: async (provider: CalendarProvider, idempotencyKey: string): Promise<string> => {
    const result = await apiClient.post<unknown>(
      "/career/calendar/connections/authorize",
      { provider, scopes: [AVAILABILITY_SCOPE] },
      { idempotencyKey },
    );
    return parseAuthorizationUrl(result, provider);
  },

  revoke: (connection: CalendarConnection, idempotencyKey: string) =>
    apiClient.post<unknown>(
      `/career/calendar/connections/${encodeURIComponent(connection.id)}/revoke`,
      { scopes: [AVAILABILITY_SCOPE] },
      { idempotencyKey, expectedVersion: connection.version },
    ),

  importAvailability: async (
    connection: CalendarConnection,
    from: string,
    to: string,
    idempotencyKey: string,
  ): Promise<CalendarAvailability> => {
    const result = await apiClient.post<unknown>(
      `/career/calendar/connections/${encodeURIComponent(connection.id)}/availability`,
      { from, to, fields: ["startsAt", "endsAt", "busy"] },
      { idempotencyKey, expectedVersion: connection.version },
    );
    return parseAvailability(result, connection.id);
  },
};
