"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CapstoneConflictState as ConflictState,
  CapstoneEmptyState as EmptyState,
  CapstoneErrorState as ErrorState,
  CapstoneLoadingState as LoadingState,
  CapstonePermissionDeniedState as DeniedState,
  CapstoneSuccessState as SuccessState,
} from "@/src/features/capstone/components/CapstoneSharedStates";
import { ApiClientError, ApiConflictError, newIdempotencyKey } from "@/src/lib/api-client";
import { careerApi } from "../shared/api";
import { hasRole } from "../shared/workflow";
import {
  AVAILABILITY_SCOPE,
  CALENDAR_PROVIDERS,
  CALENDAR_ROLES,
  localDateInput,
  validateDateRange,
  type CalendarConnection,
  type CalendarProvider,
} from "./calendar-availability";
import { calendarAvailabilityApi } from "./api";

function subscribeOnline(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError && error.status === 403) {
    return "Your role does not allow access to calendar availability.";
  }
  if (error instanceof ApiClientError && error.status === 404) {
    return "The calendar connection could not be found.";
  }
  return "The calendar request could not be completed. Please try again.";
}

function CalendarConnectionCard({
  connection,
  online,
  range,
  queryKey,
  onRefresh,
}: {
  connection: CalendarConnection;
  online: boolean;
  range: { from: string; to: string };
  queryKey: readonly unknown[];
  onRefresh: () => void;
}) {
  const keys = useRef(new Map<string, string>());
  const [notice, setNotice] = useState("");
  const queryClient = useQueryClient();
  function keyFor(action: string) {
    const existing = keys.current.get(action);
    if (existing) return existing;
    const key = newIdempotencyKey();
    keys.current.set(action, key);
    return key;
  }

  const availability = useQuery({
    queryKey: [...queryKey, connection.id, range.from, range.to],
    queryFn: () =>
      calendarAvailabilityApi.importAvailability(
        connection,
        range.from,
        range.to,
        keyFor(`import:${range.from}:${range.to}`),
      ),
    enabled: false,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

  const revoke = useMutation({
    mutationFn: () => calendarAvailabilityApi.revoke(connection, keyFor("revoke")),
    onSuccess: async () => {
      keys.current.delete("revoke");
      queryClient.removeQueries({ queryKey });
      setNotice("Calendar connection revoked. Imported availability has been cleared.");
      await queryClient.invalidateQueries({ queryKey });
      onRefresh();
    },
  });

  const importWindows = async () => {
    const result = await availability.refetch();
    if (result.isSuccess) keys.current.delete(`import:${range.from}:${range.to}`);
  };
  const conflict = revoke.error instanceof ApiConflictError || availability.error instanceof ApiConflictError;

  return (
    <article className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold capitalize text-gray-900">{connection.provider} calendar</h2>
          <p className="text-sm text-gray-600">
            Scope: <code>{AVAILABILITY_SCOPE}</code> · Connected {new Date(connection.connectedAt).toLocaleDateString()}
          </p>
          {connection.lastImportedAt && (
            <p className="text-xs text-gray-500">
              Last imported {new Date(connection.lastImportedAt).toLocaleString()}
            </p>
          )}
        </div>
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${
          connection.status === "active"
            ? "bg-green-50 text-green-800"
            : "bg-amber-50 text-amber-800"
        }`}>
          {connection.status}
        </span>
      </header>

      {notice && <SuccessState>{notice}</SuccessState>}
      {connection.status === "active" ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void importWindows()}
            disabled={!online || availability.isFetching}
            className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {availability.isFetching ? "Importing availability…" : "Import free/busy"}
          </button>
          <button
            type="button"
            onClick={() => revoke.mutate()}
            disabled={!online || revoke.isPending}
            className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-50"
          >
            {revoke.isPending ? "Revoking…" : "Revoke connection"}
          </button>
        </div>
      ) : (
        <p role="status" className="text-sm text-amber-800">
          This connection is {connection.status}. Reconnect it to import availability.
        </p>
      )}

      {availability.isFetching && <LoadingState label="Importing free/busy windows…" />}
      {availability.isError && !conflict && (
        <ErrorState message={errorMessage(availability.error)} onRetry={() => void importWindows()} />
      )}
      {connection.status === "active" && availability.isSuccess && (
        <section aria-label={`Imported availability from ${connection.provider}`}>
          <SuccessState>Availability imported. Only free/busy windows are retained.</SuccessState>
          <h3 className="font-medium text-gray-900">Free/busy windows</h3>
          {availability.data.windows.length === 0 ? (
            <EmptyState
              title="No availability windows"
              description="No free or busy time was returned for the selected date range."
            />
          ) : (
            <ul className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200">
              {availability.data.windows.map((window, index) => (
                <li key={`${window.startsAt}-${window.endsAt}-${index}`} className="flex flex-col gap-1 p-3 sm:flex-row sm:justify-between">
                  <span className="font-medium text-gray-800">{window.busy ? "Busy" : "Free"}</span>
                  <time className="text-sm text-gray-600">
                    {new Date(window.startsAt).toLocaleString()} – {new Date(window.endsAt).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-gray-500">
            Only busy/free times are shown. Event titles, attendees, descriptions, and unrelated events are not imported.
          </p>
        </section>
      )}

      {conflict && (
        <ConflictState
          message="The calendar connection changed during this request."
          onRefresh={() => {
            revoke.reset();
            availability.reset();
            void queryClient.invalidateQueries({ queryKey });
            onRefresh();
          }}
        />
      )}
      {revoke.error && !conflict && <ErrorState message={errorMessage(revoke.error)} />}
    </article>
  );
}

export function CalendarAvailabilityManager() {
  const online = useOnline();
  const [range, setRange] = useState(() => {
    const start = new Date();
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { from: localDateInput(start), to: localDateInput(end) };
  });
  const [appliedRange, setAppliedRange] = useState(range);
  const [formError, setFormError] = useState("");
  const connectKeys = useRef(new Map<CalendarProvider, string>());
  const session = useQuery({
    queryKey: ["career", "me"],
    queryFn: careerApi.session,
    retry: false,
  });
  const actor = session.data;
  const allowed = hasRole(actor, CALENDAR_ROLES);
  const queryKey = ["career", actor?.tenantId, actor?.id, "calendar-connections"] as const;
  const connections = useQuery({
    queryKey,
    queryFn: calendarAvailabilityApi.listConnections,
    enabled: allowed,
    retry: false,
  });

  const connect = useMutation({
    mutationFn: async (provider: CalendarProvider) => {
      let key = connectKeys.current.get(provider);
      if (!key) {
        key = newIdempotencyKey();
        connectKeys.current.set(provider, key);
      }
      return calendarAvailabilityApi.connect(provider, key);
    },
    onSuccess: (url, provider) => {
      connectKeys.current.delete(provider);
      window.location.assign(url);
    },
  });

  if (session.isPending) return <LoadingState label="Checking your access…" />;
  if (session.isError) {
    return <ErrorState message={errorMessage(session.error)} onRetry={() => void session.refetch()} />;
  }
  if (!actor || !allowed) return <DeniedState />;

  const activeConnections = connections.data?.filter((connection) => connection.status === "active") ?? [];

  const submitRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors = validateDateRange(range.from, range.to);
    setFormError(errors.join(" "));
    if (errors.length) return;
    setAppliedRange(range);
  };

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Private calendar availability</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-600">
          Connect a calendar with availability-only permission. Imports contain free/busy windows only—not event
          titles, attendees, descriptions, or unrelated events. You can revoke a connection at any time.
        </p>
      </header>

      {!online && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You are offline. Calendar connections and imports are disabled until the connection returns.
        </p>
      )}
      {formError && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{formError}</p>}
      {connect.error && !(connect.error instanceof ApiConflictError) && (
        <ErrorState message={errorMessage(connect.error)} />
      )}
      {connect.error instanceof ApiConflictError && (
        <ConflictState
          message="A connection request is already in progress or the calendar connection has changed."
          onRefresh={() => {
            connect.reset();
            void connections.refetch();
          }}
        />
      )}
      {connections.isPending && <LoadingState label="Loading calendar connections…" />}
      {connections.isError && (
        <ErrorState message={errorMessage(connections.error)} onRetry={() => void connections.refetch()} />
      )}

      <section aria-labelledby="connect-calendar-heading" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <h2 id="connect-calendar-heading" className="text-lg font-semibold text-gray-900">Connect a private calendar</h2>
        <p className="text-sm text-gray-600">
          The only requested permission is <code>{AVAILABILITY_SCOPE}</code>. Connections are revocable and are scoped
          to your account.
        </p>
        <div className="flex flex-wrap gap-2">
          {CALENDAR_PROVIDERS.map((provider) => (
            <button
              key={provider}
              type="button"
              onClick={() => connect.mutate(provider)}
              disabled={!online || connect.isPending}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold capitalize text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {connect.isPending && connect.variables === provider ? "Connecting…" : `Connect ${provider}`}
            </button>
          ))}
        </div>
      </section>

      <form onSubmit={submitRange} className="grid gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6">
        <label className="text-sm font-medium text-gray-800">
          Availability from
          <input
            type="date"
            value={range.from}
            onChange={(event) => setRange({ ...range, from: event.target.value })}
            className="mt-1 block w-full rounded-md border border-gray-300 p-2"
          />
        </label>
        <label className="text-sm font-medium text-gray-800">
          Availability through
          <input
            type="date"
            value={range.to}
            onChange={(event) => setRange({ ...range, to: event.target.value })}
            className="mt-1 block w-full rounded-md border border-gray-300 p-2"
          />
        </label>
        <button
          type="submit"
          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Set date range
        </button>
      </form>

      {connections.isSuccess && connections.data.length === 0 && (
        <EmptyState
          title="No calendar connections"
          description="Connect a calendar to privately import free/busy windows."
        />
      )}
      {connections.isSuccess && connections.data.length > 0 && activeConnections.length === 0 && (
        <EmptyState
          title="No active calendar connections"
          description="Reconnect an expired calendar connection to import availability."
        />
      )}
      {connections.isSuccess && connections.data.map((connection) => (
        <CalendarConnectionCard
          key={connection.id}
          connection={connection}
          online={online}
          range={appliedRange}
          queryKey={["career", actor.tenantId, actor.id, "calendar-availability"]}
          onRefresh={() => void connections.refetch()}
        />
      ))}
      {connect.isSuccess && (
        <p role="status" className="sr-only">
          Redirecting to the selected calendar provider.
        </p>
      )}
    </main>
  );
}
