import type { CareerRole } from "../shared/workflow";

export const CALENDAR_PROVIDERS = ["google", "microsoft"] as const;
export type CalendarProvider = (typeof CALENDAR_PROVIDERS)[number];
export const AVAILABILITY_SCOPE = "availability:read" as const;

export const CALENDAR_ROLES: readonly CareerRole[] = [
  "student",
  "alumni",
  "career-coach",
  "recruiter",
  "hiring-manager",
  "interviewer",
  "employer",
];

export interface CalendarConnection {
  id: string;
  provider: CalendarProvider;
  status: "active" | "revoked" | "needs-reconnect";
  scopes: readonly [typeof AVAILABILITY_SCOPE];
  version: number;
  connectedAt: string;
  lastImportedAt?: string;
}

export interface AvailabilityWindow {
  startsAt: string;
  endsAt: string;
  busy: boolean;
}

export interface CalendarAvailability {
  connectionId: string;
  windows: AvailabilityWindow[];
}

export function isCalendarProvider(value: string): value is CalendarProvider {
  return (CALENDAR_PROVIDERS as readonly string[]).includes(value);
}

export function isAllowedAuthorizationUrl(provider: CalendarProvider, value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    if (provider === "google") return url.hostname === "accounts.google.com";
    return url.hostname === "login.microsoftonline.com";
  } catch {
    return false;
  }
}

export function validateDateRange(from: string, to: string): string[] {
  const errors: string[] = [];
  const start = Date.parse(from);
  const end = Date.parse(to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    errors.push("Enter a valid availability date range.");
  } else if (start >= end) {
    errors.push("The end date must be after the start date.");
  }
  return errors;
}

export function localDateInput(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10);
}
