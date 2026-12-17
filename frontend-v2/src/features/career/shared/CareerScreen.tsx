"use client";

import React, { useId, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CapstoneConflictState as ConflictState,
  CapstoneEmptyState as EmptyState,
  CapstoneErrorState as ErrorState,
  CapstoneLoadingState as LoadingState,
  CapstonePermissionDeniedState as DeniedState,
  CapstoneSuccessState as SuccessState,
} from "@/src/features/capstone/components/CapstoneSharedStates";
import { newIdempotencyKey } from "@/src/lib/api-client";
import { careerApi, describeError, isConflict } from "./api";
import { blockedReason, hasRole, type CareerAction, type CareerActor, type CareerRecord, type CareerRole } from "./workflow";

export interface CareerField {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select" | "tags" | "checkbox";
  options?: readonly string[];
  required?: boolean;
}

export type FormValues = Record<string, string | number | boolean | string[]>;

export interface CareerScreenConfig {
  resource: string;
  title: string;
  description: string;
  viewRoles: readonly CareerRole[];
  createRoles?: readonly CareerRole[];
  createLabel?: string;
  fields?: readonly CareerField[];
  /** Returns user-facing problems; an empty list allows submission. */
  validate?: (values: FormValues, actor: CareerActor) => string[];
  actions?: readonly CareerAction[];
  summary: (record: CareerRecord) => string[];
  emptyText: string;
}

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

export function readForm(fields: readonly CareerField[], data: FormData): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    const raw = String(data.get(field.name) ?? "").trim();
    if (field.type === "checkbox") values[field.name] = data.get(field.name) === "on";
    else if (field.type === "number") values[field.name] = raw === "" ? "" : Number(raw);
    else if (field.type === "tags") values[field.name] = raw.split(",").map((tag) => tag.trim()).filter(Boolean);
    else values[field.name] = raw;
  }
  return values;
}

export function missingFields(fields: readonly CareerField[], values: FormValues): string[] {
  return fields
    .filter((field) => {
      if (!field.required) return false;
      const value = values[field.name];
      return value === "" || value === false || (Array.isArray(value) && value.length === 0);
    })
    .map((field) => `${field.label} is required.`);
}

export function CareerScreen({
  config,
  children,
}: {
  config: CareerScreenConfig;
  children?: (records: CareerRecord[], actor: CareerActor) => React.ReactNode;
}) {
  const headingId = useId();
  const online = useOnline();
  const client = useQueryClient();
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  // One key per user intent, reused if the same intent is retried.
  const keys = useRef(new Map<string, string>());

  const keyFor = (intent: string) => {
    const existing = keys.current.get(intent);
    if (existing) return existing;
    const created = newIdempotencyKey();
    keys.current.set(intent, created);
    return created;
  };

  const session = useQuery({ queryKey: ["career", "me"], queryFn: careerApi.session, retry: false });
  const actor = session.data;
  const allowed = hasRole(actor, config.viewRoles);
  const listKey = ["career", actor?.tenantId, actor?.id, config.resource];
  const list = useQuery({
    queryKey: listKey,
    queryFn: () => careerApi.list(config.resource),
    enabled: allowed,
    retry: false,
  });

  const create = useMutation({
    mutationFn: ({ payload, intent }: { payload: FormValues; intent: string }) =>
      careerApi.create(config.resource, payload, keyFor(intent)),
    onSuccess: async (_record, { intent }) => {
      keys.current.delete(intent);
      setNotice("Saved.");
      await client.invalidateQueries({ queryKey: listKey });
    },
  });

  const act = useMutation({
    mutationFn: ({ record, action, reason }: { record: CareerRecord; action: CareerAction; reason: string }) =>
      careerApi.act(config.resource, record, action.id, reason, keyFor(`${record.id}:${record.version}:${action.id}`)),
    onSuccess: async (_record, { action }) => {
      setNotice(`${action.label}: done.`);
      await client.invalidateQueries({ queryKey: listKey });
    },
  });

  if (session.isPending) return <LoadingState label="Checking your access…" />;
  if (session.isError) {
    return <ErrorState message={describeError(session.error)} onRetry={() => void session.refetch()} />;
  }
  if (!actor || !allowed) return <DeniedState />;

  const records = (list.data?.items ?? []).filter((record) => record.tenantId === actor.tenantId);
  const failure = act.error ?? create.error;
  const busy = act.isPending || create.isPending;
  const fields = config.fields ?? [];
  const canCreate = fields.length > 0 && hasRole(actor, config.createRoles ?? []);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = readForm(fields, new FormData(event.currentTarget));
    const found = [...missingFields(fields, values), ...(config.validate?.(values, actor) ?? [])];
    setProblems(found);
    setNotice(null);
    if (found.length === 0) create.mutate({ payload: values, intent: JSON.stringify(values) });
  };

  return (
    <div className="space-y-6 py-6" aria-labelledby={headingId}>
      <header>
        <h1 id={headingId} className="text-2xl font-bold text-gray-900">{config.title}</h1>
        <p className="mt-1 text-sm text-gray-600">{config.description}</p>
      </header>

      {!online && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You are offline. Changes are disabled until the connection returns.
        </p>
      )}
      {notice && <SuccessState>{notice}</SuccessState>}
      {failure &&
        (isConflict(failure) ? (
          <ConflictState
            message={describeError(failure)}
            onRefresh={() => {
              act.reset();
              create.reset();
              void list.refetch();
            }}
          />
        ) : (
          <ErrorState message={describeError(failure)} />
        ))}

      {canCreate && (
        <form onSubmit={submit} noValidate className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
          {problems.length > 0 && (
            <ul role="alert" className="list-disc pl-5 text-sm text-red-700">
              {problems.map((problem) => <li key={problem}>{problem}</li>)}
            </ul>
          )}
          {fields.map((field) => (
            <label key={field.name} className="block text-sm font-medium text-gray-800">
              {field.label}
              {field.type === "textarea" ? (
                <textarea name={field.name} className="mt-1 block w-full rounded border border-gray-300 p-2" />
              ) : field.type === "select" ? (
                <select name={field.name} className="mt-1 block w-full rounded border border-gray-300 p-2">
                  {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : field.type === "checkbox" ? (
                <input type="checkbox" name={field.name} className="ml-2" />
              ) : (
                <input
                  type={field.type === "tags" ? "text" : field.type}
                  name={field.name}
                  className="mt-1 block w-full rounded border border-gray-300 p-2"
                />
              )}
            </label>
          ))}
          <button
            type="submit"
            disabled={busy || !online}
            className="rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {config.createLabel ?? "Create"}
          </button>
        </form>
      )}

      {list.isPending && <LoadingState />}
      {list.isError && <ErrorState message={describeError(list.error)} onRetry={() => void list.refetch()} />}
      {list.isSuccess && records.length === 0 && <EmptyState title="Nothing here yet" description={config.emptyText} />}

      {records.length > 0 && (
        <ul className="space-y-3">
          {records.map((record) => (
            <li key={record.id} className="rounded-lg border border-gray-200 bg-white p-4">
              {config.summary(record).map((line, index) => (
                <p key={index} className={index === 0 ? "font-semibold text-gray-900" : "text-sm text-gray-600"}>
                  {line}
                </p>
              ))}
              <p className="mt-1 text-xs text-gray-500">
                Status: {record.state} · Version {record.version}
              </p>
              {(config.actions ?? [])
                .filter((action) => blockedReason(record, action, actor) === null)
                .map((action) => {
                  const reasonKey = `${record.id}:${action.id}`;
                  const reason = reasons[reasonKey] ?? "";
                  return (
                    <div key={action.id} className="mt-2 flex flex-wrap items-center gap-2">
                      {action.requiresReason && (
                        <input
                          aria-label={`Reason to ${action.label.toLowerCase()}`}
                          placeholder="Reason"
                          value={reason}
                          onChange={(event) => setReasons({ ...reasons, [reasonKey]: event.target.value })}
                          className="rounded border border-gray-300 p-1 text-sm"
                        />
                      )}
                      <button
                        type="button"
                        disabled={busy || !online || (action.requiresReason && !reason.trim())}
                        onClick={() => {
                          setNotice(null);
                          act.mutate({ record, action, reason: reason.trim() });
                        }}
                        className="rounded border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800 disabled:opacity-50"
                      >
                        {action.label}
                      </button>
                    </div>
                  );
                })}
            </li>
          ))}
        </ul>
      )}

      {list.isSuccess && children?.(records, actor)}
    </div>
  );
}
