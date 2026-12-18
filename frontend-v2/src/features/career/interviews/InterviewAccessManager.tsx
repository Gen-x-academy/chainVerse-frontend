"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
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
import { interviewAccessApi } from "./api";
import {
  currentParticipants,
  hasActiveInterviewAccess,
  INTERVIEW_ACCESS_ROLES,
  isCurrentParticipant,
  MAX_INSTRUCTION_LENGTH,
  toLocalDateTimeValue,
  validateAccessRequest,
  type CareerInterview,
  type IssueInterviewAccess,
} from "./interview-access";
import { hasRole, type CareerActor } from "../shared/workflow";
import { careerApi } from "../shared/api";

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

function describeInterviewError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 403) return "You are not allowed to access this interview information.";
    if (error.status === 404) return "The interview or access grant could not be found.";
  }
  return "The request could not be completed. Please try again.";
}

function isConflict(error: unknown): error is ApiConflictError {
  return error instanceof ApiConflictError;
}

function InterviewCard({
  interview,
  actor,
  online,
  now,
  onChanged,
  onExpiry,
}: {
  interview: CareerInterview;
  actor: CareerActor;
  online: boolean;
  now: number;
  onChanged: () => void;
  onExpiry: () => void;
}) {
  const instructionId = useId();
  const expiryId = useId();
  const participantId = useId();
  const queryClient = useQueryClient();
  const [participant, setParticipant] = useState("");
  const [instructions, setInstructions] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const requestKey = useRef<{ intent: string; key: string } | null>(null);
  const keyFor = (intent: string) => {
    if (requestKey.current?.intent === intent) return requestKey.current.key;
    const key = newIdempotencyKey();
    requestKey.current = { intent, key };
    return key;
  };

  const participantNow = isCurrentParticipant(interview, actor.id);
  const canManage = hasRole(actor, INTERVIEW_ACCESS_ROLES);
  const activeInterview =
    interview.status !== "cancelled" &&
    interview.status !== "completed" &&
    Date.parse(interview.endsAt) > now;
  const personalAccess = useQuery({
    queryKey: ["career", actor.tenantId, actor.id, "interview-access", interview.id],
    queryFn: () => interviewAccessApi.getMyAccess(interview.id),
    enabled: participantNow && activeInterview,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
  });

  const clearPrivateData = () => {
    setInstructions("");
    setExpiresAt("");
    setParticipant("");
    setProblems([]);
  };

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["career", "interviews"] }),
      queryClient.invalidateQueries({
        queryKey: ["career", actor.tenantId, actor.id, "interview-access", interview.id],
      }),
    ]);
    onChanged();
  };

  const issue = useMutation({
    mutationFn: (payload: IssueInterviewAccess) =>
      interviewAccessApi.issue(
        interview,
        payload,
        keyFor(`issue:${JSON.stringify(payload)}`),
      ),
    onSuccess: async () => {
      requestKey.current = null;
      clearPrivateData();
      setNotice("Time-limited interview access was issued.");
      await invalidate();
    },
  });

  const revoke = useMutation({
    mutationFn: (participantId: string) =>
      interviewAccessApi.revoke(
        interview,
        participantId,
        keyFor(`revoke:${participantId}`),
      ),
    onSuccess: async () => {
      requestKey.current = null;
      setNotice("Interview access was revoked.");
      await invalidate();
    },
  });

  const failure = issue.error ?? revoke.error;
  const busy = issue.isPending || revoke.isPending;
  const grant = personalAccess.data;
  const activeGrant = hasActiveInterviewAccess(interview, actor.id, grant, now);

  useEffect(() => {
    if (!grant?.expiresAt || !activeInterview) return;
    const deadline = Math.min(Date.parse(grant.expiresAt), Date.parse(interview.endsAt));
    const timer = window.setTimeout(() => onExpiry(), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [activeInterview, grant?.expiresAt, interview.endsAt, onExpiry]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice("");
    const form = new FormData(event.currentTarget);
    const selectedParticipant = String(form.get("participantId") ?? "");
    const rawInstructions = String(form.get("instructions") ?? "");
    const rawExpiry = String(form.get("expiresAt") ?? "");
    const expiry = rawExpiry ? new Date(rawExpiry) : null;
    const validation = validateAccessRequest(
      interview,
      selectedParticipant,
      rawInstructions,
      expiry && Number.isFinite(expiry.getTime()) ? expiry.toISOString() : rawExpiry,
      now,
    );
    setProblems(validation);
    if (validation.length) return;
    issue.mutate({
      participantId: selectedParticipant,
      instructions: rawInstructions.trim(),
      expiresAt: expiry!.toISOString(),
    });
  };

  const revokeForParticipant = (participantId: string) => {
    setNotice("");
    revoke.mutate(participantId);
  };

  return (
    <article className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{interview.title}</h2>
          <p className="text-sm text-gray-600">
            {new Date(interview.startsAt).toLocaleString()} – {new Date(interview.endsAt).toLocaleString()}
          </p>
        </div>
        <span className="w-fit rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
          {interview.status}
        </span>
      </header>

      {interview.status === "cancelled" && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          This interview was cancelled. Its meeting instructions are no longer available.
        </p>
      )}
      {!activeInterview && interview.status !== "cancelled" && (
        <p role="status" className="rounded border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
          This interview has ended. Time-limited access is no longer available.
        </p>
      )}

      {notice && <SuccessState>{notice}</SuccessState>}
      {failure &&
        (isConflict(failure) ? (
          <ConflictState
            message="Interview details changed while you were updating access."
            onRefresh={() => {
              issue.reset();
              revoke.reset();
              void invalidate();
            }}
          />
        ) : (
          <ErrorState message={describeInterviewError(failure)} />
        ))}

      {participantNow && activeInterview && (
        <section aria-label={`Private access for ${interview.title}`} className="space-y-2">
          <h3 className="font-medium text-gray-900">Your meeting or location instructions</h3>
          {personalAccess.isPending && <LoadingState label="Checking your private access…" />}
          {personalAccess.isError && (
            <ErrorState
              message={describeInterviewError(personalAccess.error)}
              onRetry={() => void personalAccess.refetch()}
            />
          )}
          {personalAccess.isSuccess &&
            (activeGrant ? (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <p className="whitespace-pre-wrap break-words text-sm text-blue-950">
                  {grant.instructions}
                </p>
                <p className="mt-3 text-xs text-blue-800">
                  Access expires {new Date(grant.expiresAt).toLocaleString()}.
                </p>
              </div>
            ) : (
              <p className="rounded border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                No active instructions are available for you.
              </p>
            ))}
        </section>
      )}

      {canManage && activeInterview && (
        <section aria-label={`Manage access for ${interview.title}`} className="space-y-4 border-t border-gray-200 pt-4">
          <h3 className="font-medium text-gray-900">Issue time-limited access</h3>
          {currentParticipants(interview).length === 0 ? (
            <p className="text-sm text-gray-600">There are no current participants to receive access.</p>
          ) : (
            <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
              <label htmlFor={participantId} className="text-sm font-medium text-gray-800">
                Current participant
                <select
                  id={participantId}
                  name="participantId"
                  required
                  value={participant}
                  onChange={(event) => setParticipant(event.target.value)}
                  disabled={busy || !online}
                  className="mt-1 block w-full rounded-md border border-gray-300 bg-white p-2"
                >
                  <option value="">Select a participant</option>
                  {currentParticipants(interview).map((current) => (
                    <option key={current.userId} value={current.userId}>
                      {current.displayName} — {current.role}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor={expiryId} className="text-sm font-medium text-gray-800">
                Access expires
                <input
                  id={expiryId}
                  name="expiresAt"
                  type="datetime-local"
                  required
                  min={toLocalDateTimeValue(now)}
                  max={toLocalDateTimeValue(interview.endsAt)}
                  value={expiresAt}
                  onChange={(event) => setExpiresAt(event.target.value)}
                  disabled={busy || !online}
                  className="mt-1 block w-full rounded-md border border-gray-300 p-2"
                />
              </label>
              <label htmlFor={instructionId} className="text-sm font-medium text-gray-800 sm:col-span-2">
                Meeting or location instructions
                <textarea
                  id={instructionId}
                  name="instructions"
                  required
                  maxLength={MAX_INSTRUCTION_LENGTH}
                  rows={4}
                  value={instructions}
                  onChange={(event) => setInstructions(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy || !online}
                  className="mt-1 block w-full resize-y rounded-md border border-gray-300 p-2"
                />
                <span className="mt-1 block text-xs text-gray-500">
                  Shared only with the selected current participant; expires by the interview end time.
                </span>
              </label>
              {problems.length > 0 && (
                <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-red-700 sm:col-span-2">
                  {problems.map((problem) => <li key={problem}>{problem}</li>)}
                </ul>
              )}
              <button
                type="submit"
                disabled={busy || !online}
                className="w-fit rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50"
              >
                {issue.isPending ? "Issuing access…" : "Issue access"}
              </button>
            </form>
          )}

          <div className="space-y-2">
            <h4 className="text-sm font-medium text-gray-800">Revoke participant access</h4>
            {currentParticipants(interview).map((current) => (
              <div key={current.userId} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-gray-700">{current.displayName} — {current.role}</span>
                <button
                  type="button"
                  onClick={() => revokeForParticipant(current.userId)}
                  disabled={busy || !online}
                  className="w-fit rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-800 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-50"
                >
                  {revoke.isPending ? "Revoking…" : `Revoke access for ${current.displayName}`}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

export function InterviewAccessManager() {
  const online = useOnline();
  const [now, setNow] = useState(() => Date.now());
  const session = useQuery({
    queryKey: ["career", "me"],
    queryFn: careerApi.session,
    retry: false,
  });
  const actor = session.data;
  const allowedRoles = [...INTERVIEW_ACCESS_ROLES, "student", "alumni"] as const;
  const allowed = hasRole(actor, allowedRoles);
  const interviews = useQuery({
    queryKey: ["career", "interviews", actor?.tenantId, actor?.id],
    queryFn: interviewAccessApi.list,
    enabled: allowed,
    retry: false,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const visibleInterviews = (interviews.data?.items ?? []).filter(
    (interview) => interview.tenantId === actor?.tenantId,
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  if (session.isPending) return <LoadingState label="Checking your access…" />;
  if (session.isError) {
    return <ErrorState message={describeInterviewError(session.error)} onRetry={() => void session.refetch()} />;
  }
  if (!actor || !allowed) return <DeniedState />;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Interview access</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-600">
          Share meeting or location instructions with current interview participants only. Access expires at the
          interview end and is unavailable after cancellation.
        </p>
      </header>

      {!online && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You are offline. Access changes are disabled until the connection returns.
        </p>
      )}
      {interviews.isPending && <LoadingState label="Loading your interviews…" />}
      {interviews.isError && (
        <ErrorState
          message={describeInterviewError(interviews.error)}
          onRetry={() => void interviews.refetch()}
        />
      )}
      {interviews.isSuccess && visibleInterviews.length === 0 && (
        <EmptyState
          title="No interviews"
          description="Interviews you participate in or manage will appear here."
        />
      )}
      {interviews.isSuccess && visibleInterviews.length > 0 && (
        <div className="space-y-4">
          {visibleInterviews.map((interview) => (
              <InterviewCard
                key={interview.id}
                interview={interview}
                actor={actor}
                online={online}
                now={now}
                onChanged={() => void interviews.refetch()}
                onExpiry={() => setNow(Date.now())}
              />
          ))}
        </div>
      )}
    </main>
  );
}
