"use client";

import React, {
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
import { hasRole, type CareerActor } from "../shared/workflow";
import { resumeApi, describeError, isConflict } from "./api";
import {
  RESUME_EXPORT_FORMATS,
  RESUME_TEMPLATES,
  type ResumeExportFormat,
  type ResumePreview,
  type ResumeRecord,
  type ResumeTemplate,
} from "./types";

type ResumeApi = typeof resumeApi;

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

function Preview({ preview }: { preview: ResumePreview }) {
  return (
    <article
      aria-label="Resume preview"
      className="rounded-lg border border-gray-300 bg-white p-5 text-gray-900 shadow-sm"
    >
      <header className="border-b border-gray-200 pb-4">
        <h3 className="text-xl font-bold">{preview.name}</h3>
        <p className="mt-1 text-sm font-medium text-gray-700">{preview.headline}</p>
        <p className="mt-3 text-sm leading-6 text-gray-700">{preview.summary}</p>
      </header>

      {preview.experience.length > 0 && (
        <section className="mt-5" aria-labelledby="resume-experience">
          <h4 id="resume-experience" className="text-sm font-bold uppercase tracking-wide text-gray-700">
            Experience
          </h4>
          <ul className="mt-2 space-y-3">
            {preview.experience.map((item, index) => (
              <li key={`${item.title}-${index}`}>
                <p className="font-semibold">{item.title}</p>
                <p className="text-sm text-gray-600">{item.organization} · {item.period}</p>
                <p className="mt-1 text-sm text-gray-700">{item.details}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {preview.education.length > 0 && (
        <section className="mt-5" aria-labelledby="resume-education">
          <h4 id="resume-education" className="text-sm font-bold uppercase tracking-wide text-gray-700">
            Education
          </h4>
          <ul className="mt-2 space-y-2">
            {preview.education.map((item, index) => (
              <li key={`${item.degree}-${index}`}>
                <p className="font-semibold">{item.degree}</p>
                <p className="text-sm text-gray-600">{item.institution} · {item.period}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {preview.skills.length > 0 && (
        <section className="mt-5" aria-labelledby="resume-skills">
          <h4 id="resume-skills" className="text-sm font-bold uppercase tracking-wide text-gray-700">
            Skills
          </h4>
          <p className="mt-2 text-sm text-gray-700">{preview.skills.join(" · ")}</p>
        </section>
      )}

      {preview.credentials.length > 0 && (
        <section className="mt-5" aria-labelledby="resume-credentials">
          <h4 id="resume-credentials" className="text-sm font-bold uppercase tracking-wide text-gray-700">
            Verified credentials
          </h4>
          <ul className="mt-2 list-disc pl-5 text-sm text-gray-700">
            {preview.credentials.map((credential) => <li key={credential}>{credential}</li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

function allowedToGenerate(actor: CareerActor | undefined): boolean {
  return hasRole(actor, ["student", "alumni"]);
}

export function ResumeGeneration({ api = resumeApi }: { api?: ResumeApi }) {
  const headingId = useId();
  const online = useOnline();
  const client = useQueryClient();
  const keys = useRef(new Map<string, string>());
  const [targetRole, setTargetRole] = useState<string | null>(null);
  const [template, setTemplate] = useState<ResumeTemplate | null>(null);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[] | null>(null);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [format, setFormat] = useState<ResumeExportFormat>("pdf");
  const [notice, setNotice] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);

  const keyFor = (intent: string) => {
    const existing = keys.current.get(intent);
    if (existing) return existing;
    const created = newIdempotencyKey();
    keys.current.set(intent, created);
    return created;
  };

  const session = useQuery({
    queryKey: ["career", "me"],
    queryFn: api.session,
    retry: false,
  });
  const actor = session.data;
  const allowed = allowedToGenerate(actor);

  const sources = useQuery({
    queryKey: ["career", actor?.tenantId, actor?.id, "resume-profile-data"],
    queryFn: api.profileSources,
    enabled: allowed,
    retry: false,
  });

  const resumes = useQuery({
    queryKey: ["career", actor?.tenantId, actor?.id, "resumes"],
    queryFn: api.list,
    enabled: allowed,
    retry: false,
  });

  const sourceItems = sources.data?.items ?? [];
  const resumeRecords = useMemo(
    () => (resumes.data?.items ?? []).filter((record) => record.tenantId === actor?.tenantId),
    [actor?.tenantId, resumes.data?.items],
  );
  const selectedResume =
    resumeRecords.find((record) => record.id === selectedResumeId) ?? resumeRecords[0];
  const effectiveTargetRole = targetRole ?? selectedResume?.targetRole ?? "";
  const effectiveTemplate = template ?? selectedResume?.template ?? "classic";
  const effectiveSourceIds =
    selectedSourceIds ?? selectedResume?.sourceIds ?? sourceItems.map((source) => source.id);

  const generate = useMutation({
    mutationFn: (payload: { targetRole: string; template: ResumeTemplate; sourceIds: string[] }) =>
      api.generate(payload, keyFor(JSON.stringify(payload))),
    onSuccess: async (record) => {
      setNotice("Resume generated.");
      setSelectedResumeId(record.id);
      setTargetRole(record.targetRole);
      setTemplate(record.template);
      setSelectedSourceIds(record.sourceIds);
      await client.invalidateQueries({ queryKey: ["career", actor?.tenantId, actor?.id, "resumes"] });
    },
  });

  const createVersion = useMutation({
    mutationFn: (resume: ResumeRecord) =>
      api.createVersion(
        resume.id,
        {
          targetRole: effectiveTargetRole,
          template: effectiveTemplate,
          sourceIds: effectiveSourceIds,
        },
        resume.version,
        keyFor(`${resume.id}:${resume.version}:version`),
      ),
    onSuccess: async (record) => {
      setNotice(`Version ${record.version} saved.`);
      setSelectedResumeId(record.id);
      setTargetRole(record.targetRole);
      setTemplate(record.template);
      setSelectedSourceIds(record.sourceIds);
      await client.invalidateQueries({ queryKey: ["career", actor?.tenantId, actor?.id, "resumes"] });
    },
  });

  const exportResume = useMutation({
    mutationFn: (resume: ResumeRecord) =>
      api.export(
        resume.id,
        { format },
        resume.version,
        keyFor(`${resume.id}:${resume.version}:export:${format}`),
      ),
    onSuccess: () => setNotice("Export is ready."),
  });

  if (session.isPending) return <LoadingState label="Checking your access…" />;
  if (session.isError) {
    return <ErrorState message={describeError(session.error)} onRetry={() => void session.refetch()} />;
  }
  if (!actor || !allowed) return <DeniedState />;

  const busy = generate.isPending || createVersion.isPending || exportResume.isPending;
  const failure = generate.error ?? createVersion.error ?? exportResume.error;

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = [
      ...(effectiveTargetRole.trim() ? [] : ["Target role is required."]),
      ...(effectiveSourceIds.length > 0 ? [] : ["Select at least one verified profile item."]),
    ];
    setProblems(found);
    setNotice(null);
    if (found.length === 0) {
      generate.mutate({
        targetRole: effectiveTargetRole.trim(),
        template: effectiveTemplate,
        sourceIds: effectiveSourceIds,
      });
    }
  };

  const refresh = () => {
    generate.reset();
    createVersion.reset();
    exportResume.reset();
    void sources.refetch();
    void resumes.refetch();
  };

  return (
    <div className="space-y-6 py-6" aria-labelledby={headingId}>
      <header>
        <h1 id={headingId} className="text-2xl font-bold text-gray-900">Resume generation</h1>
        <p className="mt-1 text-sm text-gray-600">
          Build a role-targeted resume from verified profile data.
        </p>
      </header>

      {!online && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You are offline. Resume changes and exports are disabled until the connection returns.
        </p>
      )}
      {notice && <SuccessState>{notice}</SuccessState>}
      {failure &&
        (isConflict(failure) ? (
          <ConflictState message={describeError(failure)} onRefresh={refresh} />
        ) : (
          <ErrorState message={describeError(failure)} />
        ))}

      {sources.isPending && <LoadingState label="Loading verified profile data…" />}
      {sources.isError && (
        <ErrorState message={describeError(sources.error)} onRetry={() => void sources.refetch()} />
      )}
      {sources.isSuccess && sourceItems.length === 0 && (
        <EmptyState
          title="No verified profile data"
          description="Add and verify profile data before generating a resume."
        />
      )}

      {sourceItems.length > 0 && (
        <form onSubmit={submit} noValidate className="grid gap-6 rounded-lg border border-gray-200 bg-white p-4 lg:grid-cols-2">
          {problems.length > 0 && (
            <ul role="alert" className="list-disc pl-5 text-sm text-red-700 lg:col-span-2">
              {problems.map((problem) => <li key={problem}>{problem}</li>)}
            </ul>
          )}

          <div className="space-y-4">
            <label className="block text-sm font-medium text-gray-800">
              Target role
              <input
                value={effectiveTargetRole}
                onChange={(event) => setTargetRole(event.target.value)}
                disabled={busy}
                className="mt-1 block w-full rounded border border-gray-300 p-2"
              />
            </label>

            <label className="block text-sm font-medium text-gray-800">
              Template
              <select
                value={effectiveTemplate}
                onChange={(event) => setTemplate(event.target.value as ResumeTemplate)}
                disabled={busy}
                className="mt-1 block w-full rounded border border-gray-300 p-2"
              >
                {RESUME_TEMPLATES.map((id) => <option key={id} value={id}>{id}</option>)}
              </select>
            </label>

            <fieldset>
              <legend className="text-sm font-medium text-gray-800">Verified profile data</legend>
              <div className="mt-2 space-y-2">
                {sourceItems.map((source) => (
                  <label key={source.id} className="flex items-start gap-2 rounded border border-gray-200 p-2 text-sm">
                    <input
                      type="checkbox"
                      checked={effectiveSourceIds.includes(source.id)}
                      disabled={busy}
                      onChange={(event) => {
                        setSelectedSourceIds((current) =>
                          event.target.checked
                            ? [...(current ?? effectiveSourceIds), source.id]
                            : (current ?? effectiveSourceIds).filter((id) => id !== source.id),
                        );
                      }}
                      className="mt-1"
                    />
                    <span>
                      <span className="font-medium text-gray-900">{source.label}</span>
                      <span className="block text-xs text-gray-600">{source.content}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <button
              type="submit"
              disabled={busy || !online}
              className="rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {generate.isPending ? "Generating…" : selectedResume ? "Generate another resume" : "Generate resume"}
            </button>
          </div>

          <div>
            <h2 className="text-base font-semibold text-gray-900">Preview</h2>
            {selectedResume ? (
              <div className="mt-2">
                <Preview preview={selectedResume.preview} />
              </div>
            ) : (
              <p className="mt-2 text-sm text-gray-600">Generate a resume to preview it here.</p>
            )}
          </div>
        </form>
      )}

      {resumes.isPending && <LoadingState label="Loading resume versions…" />}
      {resumes.isError && (
        <ErrorState message={describeError(resumes.error)} onRetry={() => void resumes.refetch()} />
      )}
      {resumes.isSuccess && resumeRecords.length === 0 && (
        <EmptyState title="No resumes yet" description="Generate your first role-targeted resume." />
      )}

      {resumeRecords.length > 0 && (
        <section aria-labelledby="resume-versions" className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 id="resume-versions" className="text-base font-semibold text-gray-900">Resume versions</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {resumeRecords.map((record) => (
              <button
                key={record.id}
                type="button"
                onClick={() => {
                  setSelectedResumeId(record.id);
                  setTargetRole(record.targetRole);
                  setTemplate(record.template);
                  setSelectedSourceIds(record.sourceIds);
                }}
                aria-pressed={record.id === selectedResume?.id}
                className="rounded border border-gray-300 px-3 py-2 text-sm font-medium disabled:opacity-50"
              >
                {record.targetRole} · v{record.version}
              </button>
            ))}
          </div>

          {selectedResume && (
            <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-gray-200 pt-4">
              <button
                type="button"
                disabled={
                  busy ||
                  !online ||
                  effectiveSourceIds.length === 0 ||
                  !effectiveTargetRole.trim()
                }
                onClick={() => createVersion.mutate(selectedResume)}
                className="rounded border border-gray-300 px-3 py-2 text-sm font-medium disabled:opacity-50"
              >
                {createVersion.isPending ? "Saving version…" : "Save new version"}
              </button>
              <label className="text-sm font-medium text-gray-800">
                Export format
                <select
                  value={format}
                  onChange={(event) => setFormat(event.target.value as ResumeExportFormat)}
                  disabled={busy}
                  className="ml-2 rounded border border-gray-300 p-2"
                >
                  {RESUME_EXPORT_FORMATS.map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
              </label>
              <button
                type="button"
                disabled={busy || !online}
                onClick={() => exportResume.mutate(selectedResume)}
                className="rounded bg-gray-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {exportResume.isPending ? "Preparing…" : "Export"}
              </button>
              {exportResume.data && (
                <a
                  href={exportResume.data.downloadUrl}
                  download={exportResume.data.fileName}
                  className="rounded border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-700"
                >
                  Download {exportResume.data.fileName}
                </a>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
