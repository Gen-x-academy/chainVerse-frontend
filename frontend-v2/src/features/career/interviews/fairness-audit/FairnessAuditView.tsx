"use client";

import React, { useId, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { careerApi } from "@/src/features/career/shared/api";
import {
  CareerWorkflowError,
  isRoleAllowed,
} from "@/src/features/career/shared/career-guards";
import {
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
  fairnessAuditApi,
  sanitizeFairnessReport,
  type FairnessAuditApiClient,
} from "./api/fairnessAudit";
import {
  DEFAULT_SUPPRESSION_THRESHOLD,
  DIMENSION_LABELS,
  FAIRNESS_AUDIT_ROLE_ALLOWLIST,
  getAllowedDimensionsForRoles,
  type AuditValue,
  type AuthorizedAuditDimension,
  type FairnessAuditReport,
} from "./types";

interface FairnessAuditViewProps {
  api?: FairnessAuditApiClient;
  actorOverride?: CareerActor | null;
  initialReport?: FairnessAuditReport;
}

function AuditCell({
  cell,
  suffix = "",
}: {
  cell: AuditValue<number>;
  suffix?: string;
}) {
  if (cell.suppressed) {
    return (
      <span
        className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
        title="Suppressed (cohort below threshold)"
      >
        <span aria-hidden="true">Suppressed</span>
        <span className="sr-only">{cell.label}</span>
      </span>
    );
  }
  return (
    <span className="font-medium text-slate-900">
      {cell.value}
      {suffix}{" "}
      <span className="text-xs font-normal text-slate-500">(n={cell.cohortSize})</span>
    </span>
  );
}

function AccessibleBar({
  label,
  cell,
  max = 100,
  unit = "%",
}: {
  label: string;
  cell: AuditValue<number>;
  max?: number;
  unit?: string;
}) {
  if (cell.suppressed) {
    return (
      <div className="space-y-1 text-xs text-slate-600">
        <div className="flex justify-between">
          <span>{label}</span>
          <span>Suppressed (cohort below threshold)</span>
        </div>
        <div className="h-2.5 w-full rounded bg-slate-200" aria-hidden="true" />
      </div>
    );
  }
  const pct = Math.max(0, Math.min(100, (cell.value / max) * 100));
  return (
    <div className="space-y-1 text-xs">
      <div className="flex justify-between text-slate-700">
        <span>{label}</span>
        <span className="font-medium">
          {cell.value}
          {unit} (n={cell.cohortSize})
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded bg-slate-100" aria-hidden="true">
        <div className="h-full rounded bg-blue-600" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function FairnessAuditView({
  api = fairnessAuditApi,
  actorOverride,
  initialReport,
}: FairnessAuditViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = isRoleAllowed(actor, FAIRNESS_AUDIT_ROLE_ALLOWLIST);
  const allowedDimensions = useMemo(
    () => (actor ? getAllowedDimensionsForRoles(actor.roles) : []),
    [actor],
  );

  const [dimension, setDimension] = useState<AuthorizedAuditDimension>(
    allowedDimensions[0] ?? "interview_stage",
  );
  const [dateStart, setDateStart] = useState("2026-10-01");
  const [dateEnd, setDateEnd] = useState("2026-12-18");
  const [suppressionThreshold, setSuppressionThreshold] = useState(
    DEFAULT_SUPPRESSION_THRESHOLD,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const effectiveDimension = allowedDimensions.includes(dimension)
    ? dimension
    : allowedDimensions[0] ?? "interview_stage";

  const reportQuery = useQuery({
    queryKey: [
      "career",
      "interview-fairness-audit",
      actor?.tenantId ?? "",
      effectiveDimension,
      dateStart,
      dateEnd,
      suppressionThreshold,
    ],
    queryFn: () =>
      api.fetchReport({
        tenantId: actor!.tenantId,
        dateRange: { start: dateStart, end: dateEnd },
        authorizedDimension: effectiveDimension,
        suppressionThreshold,
      }),
    enabled: Boolean(
      actor?.tenantId && authorized && allowedDimensions.length > 0 && initialReport === undefined,
    ),
    initialData: initialReport,
  });

  const report = useMemo(() => {
    if (!reportQuery.data || !actor) return null;
    if (reportQuery.data.tenantId !== actor.tenantId) return null;
    return sanitizeFairnessReport(reportQuery.data, suppressionThreshold);
  }, [reportQuery.data, actor, suppressionThreshold]);

  const isConflictError =
    reportQuery.error instanceof CareerWorkflowError &&
    (reportQuery.error.code === "STALE_VERSION" || reportQuery.error.code === "CONFLICT");

  const handleRefresh = async () => {
    setStatusMessage("Fairness audit data refreshed.");
    await queryClient.invalidateQueries({ queryKey: ["career", "interview-fairness-audit"] });
  };

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying audit permissions..." />;
  }

  if (!actor || !authorized || allowedDimensions.length === 0) {
    return (
      <CapstonePermissionDeniedState message="Your role does not have access to interview fairness and consistency audits." />
    );
  }

  const isEmpty =
    report &&
    report.stageTimings.length === 0 &&
    report.scoringVariances.length === 0 &&
    report.dropOffs.length === 0 &&
    report.accommodations.length === 0 &&
    report.outcomes.length === 0;

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-bold tracking-tight text-slate-900">
          Interview Fairness &amp; Consistency Audit
        </h1>
        <p className="text-sm text-slate-600">
          Aggregated, privacy-protected metrics across authorized non-protected dimensions only.
          Cohorts smaller than the suppression threshold ({suppressionThreshold}) are withheld.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && (
        <OfflineBanner message="You are offline. Showing cached audit metrics if available." />
      )}

      <section
        aria-label="Audit filters"
        className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label htmlFor="audit-dimension" className="block text-xs font-medium text-slate-700">
            Authorized dimension
          </label>
          <select
            id="audit-dimension"
            value={effectiveDimension}
            onChange={(e) => {
              const next = e.target.value as AuthorizedAuditDimension;
              setDimension(next);
              setStatusMessage(`Dimension changed to ${DIMENSION_LABELS[next]}.`);
            }}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {allowedDimensions.map((dim) => (
              <option key={dim} value={dim}>
                {DIMENSION_LABELS[dim]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="audit-start" className="block text-xs font-medium text-slate-700">
            Start date
          </label>
          <input
            id="audit-start"
            type="date"
            value={dateStart}
            onChange={(e) => setDateStart(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="audit-end" className="block text-xs font-medium text-slate-700">
            End date
          </label>
          <input
            id="audit-end"
            type="date"
            value={dateEnd}
            onChange={(e) => setDateEnd(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="audit-threshold" className="block text-xs font-medium text-slate-700">
            Minimum cohort threshold
          </label>
          <input
            id="audit-threshold"
            type="number"
            min={DEFAULT_SUPPRESSION_THRESHOLD}
            value={suppressionThreshold}
            onChange={(e) =>
              setSuppressionThreshold(
                Math.max(DEFAULT_SUPPRESSION_THRESHOLD, Number(e.target.value)),
              )
            }
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </section>

      {statusMessage && <CapstoneSuccessState title="Audit view updated" message={statusMessage} />}
      {reportQuery.isLoading && <CapstoneLoadingState label="Loading fairness audit metrics..." />}
      {isConflictError && (
        <CapstoneConflictState
          message={
            reportQuery.error instanceof Error
              ? reportQuery.error.message
              : "A conflict occurred while loading the audit report."
          }
          onRefresh={handleRefresh}
        />
      )}
      {reportQuery.isError && !isConflictError && (
        <CapstoneErrorState
          message={
            reportQuery.error instanceof Error
              ? reportQuery.error.message
              : "Could not load audit report."
          }
          onRetry={handleRefresh}
        />
      )}

      {!reportQuery.isLoading && !reportQuery.isError && isEmpty && (
        <CapstoneEmptyState
          title="No audit metrics for this range"
          description="Try widening the date range or selecting a different authorized dimension."
        />
      )}

      {!reportQuery.isLoading && !reportQuery.isError && report && !isEmpty && (
        <div className="space-y-6">
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            Cells labeled <strong>Suppressed (cohort below threshold)</strong> omit raw counts and
            values to protect participant privacy. No protected attributes or private interview notes
            are included in this report.
          </div>

          <section className="grid gap-6 lg:grid-cols-2" aria-label="Drop-off and outcome visuals">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Drop-off funnel (visual)</h2>
              {report.dropOffs.map((row) => (
                <AccessibleBar
                  key={row.id}
                  label={`${row.cohortLabel} — ${row.stage} completion`}
                  cell={row.completionRatePct}
                />
              ))}
            </div>
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">
                Accommodation fulfillment (visual)
              </h2>
              {report.accommodations.map((row) => (
                <AccessibleBar
                  key={row.id}
                  label={`${row.cohortLabel} fulfillment`}
                  cell={row.fulfillmentRatePct}
                />
              ))}
            </div>
          </section>

          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <caption className="mb-3 text-left text-base font-semibold text-slate-900">
                Stage timing metrics
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th scope="col" className="py-2 pr-4">Cohort</th>
                  <th scope="col" className="py-2 pr-4">Stage</th>
                  <th scope="col" className="py-2 pr-4">Median hours</th>
                  <th scope="col" className="py-2">P90 hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.stageTimings.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="py-2.5 pr-4 font-medium text-slate-900">
                      {row.cohortLabel}
                    </th>
                    <td className="py-2.5 pr-4 text-slate-700">{row.stage}</td>
                    <td className="py-2.5 pr-4">
                      <AuditCell cell={row.medianHours} suffix="h" />
                    </td>
                    <td className="py-2.5">
                      <AuditCell cell={row.p90Hours} suffix="h" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <caption className="mb-3 text-left text-base font-semibold text-slate-900">
                Scoring variance by competency
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th scope="col" className="py-2 pr-4">Cohort</th>
                  <th scope="col" className="py-2 pr-4">Competency</th>
                  <th scope="col" className="py-2 pr-4">Variance</th>
                  <th scope="col" className="py-2">Mean score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.scoringVariances.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="py-2.5 pr-4 font-medium text-slate-900">
                      {row.cohortLabel}
                    </th>
                    <td className="py-2.5 pr-4 text-slate-700">{row.competency}</td>
                    <td className="py-2.5 pr-4">
                      <AuditCell cell={row.variance} />
                    </td>
                    <td className="py-2.5">
                      <AuditCell cell={row.meanScore} suffix="/5" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <caption className="mb-3 text-left text-base font-semibold text-slate-900">
                Outcome distribution
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th scope="col" className="py-2 pr-4">Cohort</th>
                  <th scope="col" className="py-2 pr-4">Advance rate</th>
                  <th scope="col" className="py-2 pr-4">Offer rate</th>
                  <th scope="col" className="py-2">Withdrawal rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.outcomes.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="py-2.5 pr-4 font-medium text-slate-900">
                      {row.cohortLabel}
                    </th>
                    <td className="py-2.5 pr-4">
                      <AuditCell cell={row.advanceRatePct} suffix="%" />
                    </td>
                    <td className="py-2.5 pr-4">
                      <AuditCell cell={row.offerRatePct} suffix="%" />
                    </td>
                    <td className="py-2.5">
                      <AuditCell cell={row.withdrawalRatePct} suffix="%" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </main>
  );
}
