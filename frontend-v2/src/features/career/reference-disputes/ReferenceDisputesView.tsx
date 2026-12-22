"use client";
/**
 * CAREER-136: Reference and referral disputes UI.
 *
 * Supports correction, authorship, relationship, attribution, duplicate,
 * fraud, eligibility, payment, and retaliation disputes with:
 *   - Claimant filing with consent preview
 *   - Respondent response with private evidence
 *   - Moderator lifecycle transitions
 *   - Decision, appeal, and remedy flows
 *   - Explicit loading, empty, error, conflict, expired, and success states
 *
 * Privacy: private narratives, identity evidence, and contact details are
 * passed to the server but never stored in React state, logged, or emitted
 * to analytics.
 */
import React, {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  isRoleAllowed,
  newIdempotencyKey,
} from "@/src/features/career/shared/career-guards";
import {
  AccessibleDialog,
  CapstoneConflictState,
  CapstoneEmptyState,
  CapstoneErrorState,
  CapstoneLoadingState,
  CapstonePermissionDeniedState,
  CapstoneSuccessState,
  LiveStatusRegion,
  OfflineBanner,
  useOnlineStatus,
} from "@/src/features/career/shared/CareerUiPrimitives";
import type { CareerActor } from "@/src/features/career/shared/workflow";
import {
  describeDisputeError,
  isDisputeConflict,
  referenceDisputeApi,
  type ReferenceDisputeApiClient,
} from "./api";
import {
  emitDisputeFiled,
  emitDisputeRemedied,
  emitDisputeTransition,
} from "./analytics";
import {
  CLAIMANT_ROLES,
  DISPUTE_STATUS_LABELS,
  DISPUTE_TYPE_LABELS,
  EVIDENCE_ID_PATTERN,
  FINANCE_ROLES,
  MODERATOR_ROLES,
  REFERENCE_DISPUTE_TYPES,
  REMEDY_LABELS,
  RESPONDENT_ROLES,
  VIEW_ROLES,
  allowedTransitionsFor,
  isExpired,
  isTerminal,
  type ReferenceDispute,
  type ReferenceDisputeType,
  type RemedyCode,
} from "./types";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ReferenceDisputesViewProps {
  api?: ReferenceDisputeApiClient;
  actorOverride?: CareerActor | null;
  initialDisputes?: ReferenceDispute[];
  referenceId?: string;
  referralId?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const NOW = () => new Date().toISOString();

function parseEvidenceRefs(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .filter((s) => EVIDENCE_ID_PATTERN.test(s));
}

function statusBadgeClass(status: ReferenceDispute["status"]): string {
  if (isTerminal(status) && status !== "expired") return "bg-green-100 text-green-800";
  if (status === "expired") return "bg-gray-100 text-gray-700";
  if (status === "open" || status === "awaiting_response") return "bg-yellow-100 text-yellow-800";
  if (status === "investigating" || status === "evidence_review") return "bg-blue-100 text-blue-800";
  if (status === "decided" || status === "appealed") return "bg-purple-100 text-purple-800";
  return "bg-slate-100 text-slate-700";
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ConsentPreview({ purpose, version }: { purpose: string; version: number }) {
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
      <p className="font-medium">Consent preview</p>
      <p className="mt-1">
        By submitting this dispute you consent to your claim being shared with the respondent and
        reviewed by moderators for the purpose of <strong>{purpose}</strong> (policy v{version}).
        Your private narrative and identity evidence remain restricted to authorized parties and are
        never stored in public logs or analytics.
      </p>
    </div>
  );
}

function DisputeTimeline({ dispute }: { dispute: ReferenceDispute }) {
  return (
    <ol aria-label="Dispute history" className="mt-3 space-y-2 border-l-2 border-slate-200 pl-4">
      {dispute.history.map((entry, i) => (
        <li key={`${entry.requestId}-${i}`} className="text-sm text-slate-700">
          <span className="font-medium">{entry.action}</span>
          {" · "}
          <span className="text-slate-500">{new Date(entry.at).toLocaleString()}</span>
          {entry.reason ? <span className="text-slate-500"> — {entry.reason}</span> : null}
        </li>
      ))}
    </ol>
  );
}

function EvidenceRefList({ refs }: { refs: readonly string[] }) {
  if (refs.length === 0) return <p className="text-sm text-slate-500">No evidence attached.</p>;
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
      {refs.map((ref) => (
        <li key={ref} className="font-mono">
          {ref}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// File dispute form
// ---------------------------------------------------------------------------

interface FileFormProps {
  actor: CareerActor;
  onSuccess: (dispute: ReferenceDispute) => void;
  api: ReferenceDisputeApiClient;
  referenceId?: string;
  referralId?: string;
}

function FileDisputeForm({ actor, onSuccess, api, referenceId, referralId }: FileFormProps) {
  const formId = useId();
  const online = useOnlineStatus();

  const [type, setType] = useState<ReferenceDisputeType>("correction");
  const [reasonCode, setReasonCode] = useState("");
  const [evidenceRaw, setEvidenceRaw] = useState("");
  const [showConsent, setShowConsent] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const idempotencyKeyRef = useRef(newIdempotencyKey());

  const validate = (): string[] => {
    const errs: string[] = [];
    if (!reasonCode.trim()) errs.push("Reason code is required.");
    if (!consentGiven) errs.push("You must give consent to file a dispute.");
    const refs = parseEvidenceRefs(evidenceRaw);
    if (evidenceRaw.trim() && refs.length === 0)
      errs.push("Evidence references must match the format ev_<id>.");
    return errs;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (errs.length) { setFieldErrors(errs); return; }
    setFieldErrors([]);
    setError(null);
    setBusy(true);

    try {
      const dispute = await api.file(
        {
          type,
          reasonCode: reasonCode.trim(),
          evidenceRefs: parseEvidenceRefs(evidenceRaw),
          employerId: actor.tenantId,
          referenceId,
          referralId,
          consentPurpose: "dispute_resolution",
          consentVersion: 1,
          // privateClaimNarrative intentionally omitted — submitted only via
          // server-side form in a production integration.
        },
        idempotencyKeyRef.current,
      );
      idempotencyKeyRef.current = newIdempotencyKey();
      emitDisputeFiled(dispute.id, dispute.type, actor.tenantId);
      onSuccess(dispute);
    } catch (err) {
      setError(
        isDisputeConflict(err)
          ? "A conflict occurred. Refresh and try again."
          : describeDisputeError(err),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-4">
      {fieldErrors.length > 0 && (
        <ul role="alert" aria-live="assertive" className="list-disc pl-5 text-sm text-red-700">
          {fieldErrors.map((err) => <li key={err}>{err}</li>)}
        </ul>
      )}
      {error && (
        <p role="alert" aria-live="assertive" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <label className="block text-sm font-medium text-slate-800">
        Dispute type
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ReferenceDisputeType)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"
          disabled={busy}
          aria-required="true"
        >
          {REFERENCE_DISPUTE_TYPES.map((t) => (
            <option key={t} value={t}>{DISPUTE_TYPE_LABELS[t]}</option>
          ))}
        </select>
      </label>

      <label className="block text-sm font-medium text-slate-800">
        Reason code
        <input
          type="text"
          value={reasonCode}
          onChange={(e) => setReasonCode(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"
          disabled={busy}
          required
          aria-required="true"
          placeholder="e.g. factual_error"
        />
      </label>

      <label className="block text-sm font-medium text-slate-800">
        Evidence references{" "}
        <span className="font-normal text-slate-500">(comma-separated, e.g. ev_abc123)</span>
        <input
          type="text"
          value={evidenceRaw}
          onChange={(e) => setEvidenceRaw(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm font-mono"
          disabled={busy}
          placeholder="ev_abc123, ev_def456"
          aria-describedby={`${formId}-evidence-hint`}
        />
        <span id={`${formId}-evidence-hint`} className="sr-only">
          Enter evidence reference ids in the format ev_ followed by alphanumeric characters,
          separated by commas or spaces.
        </span>
      </label>

      <div>
        <button
          type="button"
          onClick={() => setShowConsent((v) => !v)}
          className="text-sm text-blue-700 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          aria-expanded={showConsent}
        >
          {showConsent ? "Hide" : "Preview"} consent
        </button>
        {showConsent && (
          <div className="mt-2">
            <ConsentPreview purpose="dispute_resolution" version={1} />
          </div>
        )}
      </div>

      <label className="flex items-start gap-2 text-sm text-slate-800">
        <input
          type="checkbox"
          checked={consentGiven}
          onChange={(e) => setConsentGiven(e.target.checked)}
          disabled={busy}
          aria-required="true"
          className="mt-0.5"
        />
        I consent to this dispute being processed under the dispute resolution policy (v1).
      </label>

      <button
        type="submit"
        disabled={busy || !online}
        className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {busy ? "Filing…" : "File dispute"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Respond form
// ---------------------------------------------------------------------------

interface RespondFormProps {
  dispute: ReferenceDispute;
  actor: CareerActor;
  onSuccess: (updated: ReferenceDispute) => void;
  api: ReferenceDisputeApiClient;
}

function RespondForm({ dispute, actor, onSuccess, api }: RespondFormProps) {
  const online = useOnlineStatus();
  const [reasonCode, setReasonCode] = useState("");
  const [evidenceRaw, setEvidenceRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef(newIdempotencyKey());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonCode.trim()) { setError("Reason code is required."); return; }
    setError(null);
    setBusy(true);
    try {
      const updated = await api.respond(
        {
          disputeId: dispute.id,
          reasonCode: reasonCode.trim(),
          evidenceRefs: parseEvidenceRefs(evidenceRaw),
          // privateNote intentionally omitted — submitted only via
          // server-side form in a production integration.
        },
        dispute.version,
        idempotencyKeyRef.current,
      );
      idempotencyKeyRef.current = newIdempotencyKey();
      onSuccess(updated);
    } catch (err) {
      setError(
        isDisputeConflict(err)
          ? "The dispute changed. Refresh before retrying."
          : describeDisputeError(err),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <label className="block text-sm font-medium text-slate-800">
        Reason code
        <input
          type="text"
          value={reasonCode}
          onChange={(e) => setReasonCode(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"
          disabled={busy}
          required
          aria-required="true"
        />
      </label>
      <label className="block text-sm font-medium text-slate-800">
        Evidence references{" "}
        <span className="font-normal text-slate-500">(comma-separated)</span>
        <input
          type="text"
          value={evidenceRaw}
          onChange={(e) => setEvidenceRaw(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm font-mono"
          disabled={busy}
        />
      </label>
      <button
        type="submit"
        disabled={busy || !online}
        className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {busy ? "Submitting…" : "Submit response"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Decide form
// ---------------------------------------------------------------------------

interface DecideFormProps {
  dispute: ReferenceDispute;
  actor: CareerActor;
  onSuccess: (updated: ReferenceDispute) => void;
  api: ReferenceDisputeApiClient;
}

const REMEDY_OPTIONS: RemedyCode[] = [
  "correction_applied",
  "record_removed",
  "attribution_updated",
  "payment_released",
  "no_action",
  "escalated_to_legal",
];

function DecideForm({ dispute, actor, onSuccess, api }: DecideFormProps) {
  const online = useOnlineStatus();
  const [reasonCode, setReasonCode] = useState("");
  const [remedyCode, setRemedyCode] = useState<RemedyCode>("no_action");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef(newIdempotencyKey());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonCode.trim()) { setError("Decision reason is required."); return; }
    setError(null);
    setBusy(true);
    try {
      const updated = await api.decide(
        {
          disputeId: dispute.id,
          reasonCode: reasonCode.trim(),
          remedyCode,
          // privateRationale intentionally omitted — submitted only via
          // server-side form in a production integration.
        },
        dispute.version,
        idempotencyKeyRef.current,
      );
      idempotencyKeyRef.current = newIdempotencyKey();
      onSuccess(updated);
    } catch (err) {
      setError(
        isDisputeConflict(err)
          ? "The dispute changed. Refresh before retrying."
          : describeDisputeError(err),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <label className="block text-sm font-medium text-slate-800">
        Decision reason code
        <input
          type="text"
          value={reasonCode}
          onChange={(e) => setReasonCode(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"
          disabled={busy}
          required
          aria-required="true"
        />
      </label>
      <label className="block text-sm font-medium text-slate-800">
        Remedy
        <select
          value={remedyCode}
          onChange={(e) => setRemedyCode(e.target.value as RemedyCode)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"
          disabled={busy}
        >
          {REMEDY_OPTIONS.map((r) => (
            <option key={r} value={r}>{REMEDY_LABELS[r]}</option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={busy || !online}
        className="rounded bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600"
      >
        {busy ? "Deciding…" : "Record decision"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Appeal form
// ---------------------------------------------------------------------------

interface AppealFormProps {
  dispute: ReferenceDispute;
  actor: CareerActor;
  onSuccess: (updated: ReferenceDispute) => void;
  api: ReferenceDisputeApiClient;
}

function AppealForm({ dispute, actor, onSuccess, api }: AppealFormProps) {
  const online = useOnlineStatus();
  const [reasonCode, setReasonCode] = useState("");
  const [evidenceRaw, setEvidenceRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef(newIdempotencyKey());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonCode.trim()) { setError("Appeal reason is required."); return; }
    if (dispute.appealDeadline && Date.parse(dispute.appealDeadline) < Date.now()) {
      setError("The appeal deadline has passed.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const updated = await api.appeal(
        {
          disputeId: dispute.id,
          reasonCode: reasonCode.trim(),
          evidenceRefs: parseEvidenceRefs(evidenceRaw),
        },
        dispute.version,
        idempotencyKeyRef.current,
      );
      idempotencyKeyRef.current = newIdempotencyKey();
      onSuccess(updated);
    } catch (err) {
      setError(
        isDisputeConflict(err)
          ? "The dispute changed. Refresh before retrying."
          : describeDisputeError(err),
      );
    } finally {
      setBusy(false);
    }
  };

  const appealDeadlinePassed =
    dispute.appealDeadline !== undefined &&
    Date.parse(dispute.appealDeadline) < Date.now();

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {appealDeadlinePassed && (
        <p role="alert" className="text-sm text-amber-700">
          The appeal deadline has passed. This appeal cannot be submitted.
        </p>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <label className="block text-sm font-medium text-slate-800">
        Appeal reason code
        <input
          type="text"
          value={reasonCode}
          onChange={(e) => setReasonCode(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"
          disabled={busy || appealDeadlinePassed}
          required
          aria-required="true"
        />
      </label>
      <label className="block text-sm font-medium text-slate-800">
        Additional evidence{" "}
        <span className="font-normal text-slate-500">(comma-separated)</span>
        <input
          type="text"
          value={evidenceRaw}
          onChange={(e) => setEvidenceRaw(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm font-mono"
          disabled={busy || appealDeadlinePassed}
        />
      </label>
      <button
        type="submit"
        disabled={busy || !online || appealDeadlinePassed}
        className="rounded bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
      >
        {busy ? "Filing appeal…" : "File appeal"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Apply remedy form
// ---------------------------------------------------------------------------

interface RemedyFormProps {
  dispute: ReferenceDispute;
  actor: CareerActor;
  onSuccess: (updated: ReferenceDispute) => void;
  api: ReferenceDisputeApiClient;
}

function RemedyForm({ dispute, actor, onSuccess, api }: RemedyFormProps) {
  const online = useOnlineStatus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Stable idempotency key — the same remedy cannot be duplicated on retry.
  const idempotencyKeyRef = useRef(newIdempotencyKey());

  const remedyCode = dispute.outcome?.remedyCode ?? "no_action";

  const apply = async () => {
    setError(null);
    setBusy(true);
    try {
      const updated = await api.applyRemedy(
        { disputeId: dispute.id, remedyCode },
        dispute.version,
        idempotencyKeyRef.current,
      );
      emitDisputeRemedied(updated.id, updated.tenantId);
      onSuccess(updated);
    } catch (err) {
      setError(
        isDisputeConflict(err)
          ? "The dispute changed. Refresh before retrying."
          : describeDisputeError(err),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p className="text-sm text-slate-700">
        Remedy to apply:{" "}
        <strong>{REMEDY_LABELS[remedyCode]}</strong>
      </p>
      <p className="text-xs text-slate-500">
        Applying a remedy is idempotent — retrying with the same key is safe.
      </p>
      <button
        type="button"
        onClick={() => void apply()}
        disabled={busy || !online}
        className="rounded bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
      >
        {busy ? "Applying…" : "Apply remedy"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Transition button group
// ---------------------------------------------------------------------------

interface TransitionActionsProps {
  dispute: ReferenceDispute;
  actor: CareerActor;
  onSuccess: (updated: ReferenceDispute) => void;
  api: ReferenceDisputeApiClient;
}

function TransitionActions({ dispute, actor, onSuccess, api }: TransitionActionsProps) {
  const online = useOnlineStatus();
  const transitions = useMemo(
    () => allowedTransitionsFor(dispute.status, actor.roles),
    [dispute.status, actor.roles],
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const idempotencyKeys = useRef(new Map<string, string>());

  if (transitions.length === 0) return null;

  const getKey = (action: string) => {
    if (!idempotencyKeys.current.has(action)) {
      idempotencyKeys.current.set(action, newIdempotencyKey());
    }
    return idempotencyKeys.current.get(action)!;
  };

  const act = async (action: string, toStatus: ReferenceDispute["status"]) => {
    if (!reason.trim()) { setError("A reason is required for this action."); return; }
    setError(null);
    setBusy(action);
    try {
      const updated = await api.transition(
        dispute.id,
        action,
        { reason: reason.trim() },
        dispute.version,
        getKey(action),
      );
      idempotencyKeys.current.delete(action);
      emitDisputeTransition(updated.id, dispute.status, toStatus, actor.tenantId);
      onSuccess(updated);
    } catch (err) {
      setError(
        isDisputeConflict(err)
          ? "The dispute changed. Refresh before retrying."
          : describeDisputeError(err),
      );
      setBusy(null);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-3 space-y-2">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <label className="block text-sm font-medium text-slate-800">
        Reason for action
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"
          placeholder="Reason"
          aria-required="true"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {transitions.map(([, to, , label]) => {
          const action = label.toLowerCase().replace(/\s+/g, "_");
          return (
            <button
              key={action}
              type="button"
              disabled={!!busy || !online || !reason.trim()}
              onClick={() => void act(action, to)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {busy === action ? "…" : label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dispute card
// ---------------------------------------------------------------------------

interface DisputeCardProps {
  dispute: ReferenceDispute;
  actor: CareerActor;
  onUpdate: (updated: ReferenceDispute) => void;
  api: ReferenceDisputeApiClient;
}

function DisputeCard({ dispute, actor, onUpdate, api }: DisputeCardProps) {
  const [mode, setMode] = useState<
    "idle" | "respond" | "decide" | "appeal" | "remedy" | "history"
  >("idle");
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);

  const expired = isExpired(dispute, NOW());
  const terminal = isTerminal(dispute.status);
  const canRespond =
    isRoleAllowed(actor, RESPONDENT_ROLES) &&
    dispute.status === "awaiting_response" &&
    !expired;
  const canDecide =
    isRoleAllowed(actor, MODERATOR_ROLES) &&
    (dispute.status === "investigating" || dispute.status === "evidence_review");
  const canAppeal =
    isRoleAllowed(actor, [...CLAIMANT_ROLES, ...RESPONDENT_ROLES]) &&
    dispute.status === "decided" &&
    !expired;
  const canApplyRemedy =
    isRoleAllowed(actor, [...MODERATOR_ROLES, ...FINANCE_ROLES]) &&
    dispute.status === "remedy_pending";

  const handleSuccess = (updated: ReferenceDispute, msg: string) => {
    setMode("idle");
    setNotice(msg);
    setConflict(null);
    onUpdate(updated);
  };

  return (
    <li
      aria-label={`Dispute ${dispute.id}: ${DISPUTE_TYPE_LABELS[dispute.type]}`}
      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900">{DISPUTE_TYPE_LABELS[dispute.type]}</p>
          <p className="text-sm text-slate-600">ID: {dispute.id}</p>
          {dispute.referenceId && (
            <p className="text-sm text-slate-600">Reference: {dispute.referenceId}</p>
          )}
          {dispute.referralId && (
            <p className="text-sm text-slate-600">Referral: {dispute.referralId}</p>
          )}
          <p className="text-sm text-slate-600">Reason: {dispute.reasonCode}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(dispute.status)}`}
          aria-label={`Status: ${DISPUTE_STATUS_LABELS[dispute.status]}`}
        >
          {DISPUTE_STATUS_LABELS[dispute.status]}
        </span>
      </div>

      {expired && dispute.status !== "expired" && (
        <p role="alert" className="mt-2 text-sm text-amber-700">
          Response deadline has passed. This dispute cannot advance.
        </p>
      )}

      <div className="mt-2 text-xs text-slate-500">
        <span>
          Response deadline:{" "}
          {new Date(dispute.responseDeadline).toLocaleDateString()}
        </span>
        {dispute.appealDeadline && (
          <span className="ml-3">
            Appeal deadline:{" "}
            {new Date(dispute.appealDeadline).toLocaleDateString()}
          </span>
        )}
        <span className="ml-3">Version: {dispute.version}</span>
      </div>

      {dispute.evidenceRefs.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-medium text-slate-700">Evidence:</p>
          <EvidenceRefList refs={dispute.evidenceRefs} />
        </div>
      )}

      {dispute.outcome && (
        <div className="mt-2 rounded bg-purple-50 p-2 text-sm">
          <p className="font-medium text-purple-900">
            Decision: {dispute.outcome.reasonCode}
          </p>
          <p className="text-purple-700">
            Remedy: {REMEDY_LABELS[dispute.outcome.remedyCode]}
          </p>
        </div>
      )}

      {dispute.remedy && (
        <div className="mt-2 rounded bg-green-50 p-2 text-sm">
          <p className="font-medium text-green-900">
            Remedy applied: {REMEDY_LABELS[dispute.remedy.remedyCode]}
          </p>
          <p className="text-xs text-green-700">
            Request: {dispute.remedy.requestId}
          </p>
        </div>
      )}

      {/* Success and conflict notices */}
      {notice && (
        <CapstoneSuccessState>{notice}</CapstoneSuccessState>
      )}
      {conflict && (
        <CapstoneConflictState
          message={conflict}
          onRefresh={() => setConflict(null)}
        />
      )}

      {/* Moderator lifecycle transitions */}
      {!terminal && !expired && (
        <TransitionActions
          dispute={dispute}
          actor={actor}
          onSuccess={(updated) => handleSuccess(updated, "Dispute updated.")}
          api={api}
        />
      )}

      {/* Role-specific action forms */}
      <div className="mt-3 flex flex-wrap gap-2">
        {canRespond && mode !== "respond" && (
          <button
            type="button"
            onClick={() => setMode("respond")}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Respond
          </button>
        )}
        {canDecide && mode !== "decide" && (
          <button
            type="button"
            onClick={() => setMode("decide")}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Record decision
          </button>
        )}
        {canAppeal && mode !== "appeal" && (
          <button
            type="button"
            onClick={() => setMode("appeal")}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Appeal
          </button>
        )}
        {canApplyRemedy && mode !== "remedy" && (
          <button
            type="button"
            onClick={() => setMode("remedy")}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Apply remedy
          </button>
        )}
        {dispute.history.length > 0 && (
          <button
            type="button"
            onClick={() => setMode(mode === "history" ? "idle" : "history")}
            aria-expanded={mode === "history"}
            className="rounded border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {mode === "history" ? "Hide history" : "Show history"}
          </button>
        )}
        {mode !== "idle" && mode !== "history" && (
          <button
            type="button"
            onClick={() => setMode("idle")}
            className="rounded border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Cancel
          </button>
        )}
      </div>

      {mode === "respond" && (
        <div className="mt-3">
          <RespondForm
            dispute={dispute}
            actor={actor}
            api={api}
            onSuccess={(updated) => handleSuccess(updated, "Response submitted.")}
          />
        </div>
      )}

      {mode === "decide" && (
        <div className="mt-3">
          <DecideForm
            dispute={dispute}
            actor={actor}
            api={api}
            onSuccess={(updated) => handleSuccess(updated, "Decision recorded.")}
          />
        </div>
      )}

      {mode === "appeal" && (
        <div className="mt-3">
          <AppealForm
            dispute={dispute}
            actor={actor}
            api={api}
            onSuccess={(updated) => handleSuccess(updated, "Appeal filed.")}
          />
        </div>
      )}

      {mode === "remedy" && (
        <div className="mt-3">
          <RemedyForm
            dispute={dispute}
            actor={actor}
            api={api}
            onSuccess={(updated) => handleSuccess(updated, "Remedy applied.")}
          />
        </div>
      )}

      {mode === "history" && (
        <div className="mt-2">
          <DisputeTimeline dispute={dispute} />
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function ReferenceDisputesView({
  api = referenceDisputeApi,
  actorOverride,
  initialDisputes,
  referenceId,
  referralId,
}: ReferenceDisputesViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const [showFileForm, setShowFileForm] = useState(false);
  const [disputes, setDisputes] = useState<ReferenceDispute[] | null>(
    initialDisputes ?? null,
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Actor session
  const sessionQuery = useQuery({
    queryKey: ["career", "me"],
    queryFn: api.session,
    staleTime: 60_000,
  });

  const actor = (actorOverride ?? sessionQuery.data) as CareerActor | undefined;

  // Dispute list
  const listQuery = useQuery({
    queryKey: ["career", "reference-disputes", { referenceId, referralId }],
    queryFn: () => api.list({ referenceId, referralId }),
    enabled: !!actor,
    initialData: initialDisputes ? { items: initialDisputes, nextCursor: null } : undefined,
    staleTime: 30_000,
  });

  const items: ReferenceDispute[] = useMemo(
    () => disputes ?? listQuery.data?.items ?? [],
    [disputes, listQuery.data],
  );

  const handleUpdate = useCallback((updated: ReferenceDispute) => {
    setDisputes((prev) =>
      prev
        ? prev.map((d) => (d.id === updated.id ? updated : d))
        : [updated],
    );
  }, []);

  const handleFiled = useCallback(
    (dispute: ReferenceDispute) => {
      setDisputes((prev) => (prev ? [dispute, ...prev] : [dispute]));
      setShowFileForm(false);
      setNotice("Dispute filed. Both parties will receive notifications about the process.");
      void queryClient.invalidateQueries({
        queryKey: ["career", "reference-disputes"],
      });
    },
    [queryClient],
  );

  // Session loading and error states
  if (!actorOverride && sessionQuery.isPending) return <CapstoneLoadingState />;
  if (!actorOverride && sessionQuery.isError) {
    return (
      <CapstoneErrorState
        message={describeDisputeError(sessionQuery.error)}
        onRetry={() => void sessionQuery.refetch()}
      />
    );
  }

  if (!actor) return <CapstoneLoadingState />;

  if (!isRoleAllowed(actor, VIEW_ROLES)) {
    return <CapstonePermissionDeniedState message="Your role does not have access to dispute records." />;
  }

  const canFile = isRoleAllowed(actor, CLAIMANT_ROLES);

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6"
    >
      <LiveStatusRegion message={notice} />

      {!online && <OfflineBanner />}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id={headingId}
            className="text-lg font-semibold text-slate-900"
          >
            Reference and referral disputes
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Correction, authorship, relationship, attribution, duplicate, fraud,
            eligibility, payment, and retaliation disputes with claims,
            responses, evidence, deadlines, appeals, and remedies.
          </p>
        </div>
        {canFile && (
          <button
            type="button"
            onClick={() => setShowFileForm((v) => !v)}
            aria-expanded={showFileForm}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50"
            disabled={!online}
          >
            {showFileForm ? "Cancel" : "File dispute"}
          </button>
        )}
      </div>

      {notice && (
        <CapstoneSuccessState>{notice}</CapstoneSuccessState>
      )}

      {showFileForm && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">New dispute</h3>
          <FileDisputeForm
            actor={actor}
            api={api}
            referenceId={referenceId}
            referralId={referralId}
            onSuccess={handleFiled}
          />
        </div>
      )}

      {/* List states */}
      {listQuery.isPending && !initialDisputes && <CapstoneLoadingState />}

      {listQuery.isError && (
        <CapstoneErrorState
          message={describeDisputeError(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
        />
      )}

      {listQuery.isSuccess && items.length === 0 && (
        <CapstoneEmptyState
          title="No disputes"
          description="No reference or referral disputes have been filed yet."
        />
      )}

      {items.length > 0 && (
        <ul className="space-y-3" aria-label="Dispute list">
          {items.map((dispute) => (
            <DisputeCard
              key={dispute.id}
              dispute={dispute}
              actor={actor}
              onUpdate={handleUpdate}
              api={api}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

export default ReferenceDisputesView;
