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
import { credentialExportApi, describeError, isConflict } from "./api";
import {
  CREDENTIAL_DELIVERY_METHODS,
  CREDENTIAL_EXPORT_FORMATS,
  type CredentialDeliveryMethod,
  type CredentialExportFormat,
  type CredentialExportRecord,
  type CredentialPackage,
  type PortableCredential,
} from "./types";

type CredentialExportApi = typeof credentialExportApi;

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

function allowedToExport(actor: CareerActor | undefined): boolean {
  return hasRole(actor, ["student", "alumni"]);
}

function validRecipient(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function PackagePreview({ packageData }: { packageData: CredentialPackage }) {
  return (
    <article
      aria-label="Credential package preview"
      className="rounded-lg border border-gray-300 bg-white p-5 text-gray-900 shadow-sm"
    >
      <header className="border-b border-gray-200 pb-4">
        <h3 className="text-lg font-bold">Portable credential package</h3>
        <p className="mt-1 text-sm text-gray-600">
          {packageData.format.toUpperCase()} · version {packageData.version}
        </p>
        <p className="mt-2 text-sm text-gray-700">
          Generated {packageData.generatedAt}
        </p>
      </header>

      <section className="mt-5" aria-labelledby="credential-package-issuer">
        <h4 id="credential-package-issuer" className="text-sm font-bold uppercase tracking-wide text-gray-700">
          Issuer metadata
        </h4>
        <p className="mt-2 text-sm font-medium">{packageData.issuer.name}</p>
        {packageData.issuer.did && (
          <p className="text-sm text-gray-600">DID: {packageData.issuer.did}</p>
        )}
        {packageData.issuer.url && (
          <p className="text-sm text-gray-600">Issuer URL: {packageData.issuer.url}</p>
        )}
      </section>

      <section className="mt-5" aria-labelledby="credential-package-integrity">
        <h4 id="credential-package-integrity" className="text-sm font-bold uppercase tracking-wide text-gray-700">
          Integrity proof
        </h4>
        <p className="mt-2 break-all font-mono text-xs text-gray-700">
          {packageData.integrityProof.type}: {packageData.integrityProof.sha256}
        </p>
      </section>

      <section className="mt-5" aria-labelledby="credential-package-status">
        <h4 id="credential-package-status" className="text-sm font-bold uppercase tracking-wide text-gray-700">
          Status references
        </h4>
        {packageData.statusReferences.length === 0 ? (
          <p className="mt-2 text-sm text-gray-600">No status references are included.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm text-gray-700">
            {packageData.statusReferences.map((reference) => (
              <li key={reference.credentialId}>
                <span className="font-medium">{reference.credentialId}</span>
                {" · "}
                {reference.type}: {reference.url}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5" aria-labelledby="credential-package-credentials">
        <h4 id="credential-package-credentials" className="text-sm font-bold uppercase tracking-wide text-gray-700">
          Credentials
        </h4>
        <ul className="mt-2 space-y-3">
          {packageData.credentials.map((credential) => (
            <li key={credential.id} className="rounded border border-gray-200 p-3">
              <p className="font-semibold">{credential.title}</p>
              <p className="text-sm text-gray-600">
                {credential.issuer.name} · {credential.status}
              </p>
              <p className="text-xs text-gray-500">
                Issued {credential.issuedAt}
                {credential.expiresAt ? ` · expires ${credential.expiresAt}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

function CredentialChoice({ credential }: { credential: PortableCredential }) {
  return (
    <>
      <span className="font-medium text-gray-900">{credential.title}</span>
      <span className="block text-xs text-gray-600">
        {credential.issuer.name} · {credential.status}
      </span>
    </>
  );
}

export function CredentialExport({ api = credentialExportApi }: { api?: CredentialExportApi }) {
  const headingId = useId();
  const online = useOnline();
  const client = useQueryClient();
  const keys = useRef(new Map<string, string>());
  const [selectedCredentialIds, setSelectedCredentialIds] = useState<string[] | null>(null);
  const [format, setFormat] = useState<CredentialExportFormat | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<CredentialDeliveryMethod | null>(null);
  const [recipient, setRecipient] = useState<string | null>(null);
  const [selectedExportId, setSelectedExportId] = useState<string | null>(null);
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
  const allowed = allowedToExport(actor);

  const credentials = useQuery({
    queryKey: ["career", actor?.tenantId, actor?.id, "credentials"],
    queryFn: api.credentials,
    enabled: allowed,
    retry: false,
  });

  const exports = useQuery({
    queryKey: ["career", actor?.tenantId, actor?.id, "credential-exports"],
    queryFn: api.list,
    enabled: allowed,
    retry: false,
  });

  const credentialItems = credentials.data?.items ?? [];
  const exportRecords = useMemo(
    () => (exports.data?.items ?? []).filter((record) => record.tenantId === actor?.tenantId),
    [actor?.tenantId, exports.data?.items],
  );
  const selectedExport =
    exportRecords.find((record) => record.id === selectedExportId) ?? exportRecords[0];
  const effectiveCredentialIds =
    selectedCredentialIds ?? selectedExport?.credentialIds ?? credentialItems.map((item) => item.id);
  const effectiveFormat = format ?? selectedExport?.format ?? "json";
  const effectiveDelivery = deliveryMethod ?? selectedExport?.deliveryMethod ?? "download";
  const effectiveRecipient = recipient ?? selectedExport?.recipient ?? "";
  const recipientValid =
    effectiveDelivery !== "email" || validRecipient(effectiveRecipient);

  const generate = useMutation({
    mutationFn: (payload: {
      credentialIds: string[];
      format: CredentialExportFormat;
      deliveryMethod: CredentialDeliveryMethod;
      recipient?: string;
    }) => api.generate(payload, keyFor(JSON.stringify(payload))),
    onSuccess: async (record, payload) => {
      keys.current.delete(JSON.stringify(payload));
      setNotice("Credential package generated.");
      setSelectedExportId(record.id);
      setSelectedCredentialIds(record.credentialIds);
      setFormat(record.format);
      setDeliveryMethod(record.deliveryMethod);
      setRecipient(record.recipient ?? "");
      await client.invalidateQueries({
        queryKey: ["career", actor?.tenantId, actor?.id, "credential-exports"],
      });
    },
  });

  const deliver = useMutation({
    mutationFn: (record: CredentialExportRecord) =>
      api.deliver(
        record.id,
        {
          deliveryMethod: effectiveDelivery,
          ...(effectiveDelivery === "email" ? { recipient: effectiveRecipient.trim() } : {}),
        },
        record.version,
        keyFor(`${record.id}:${record.version}:deliver:${effectiveDelivery}`),
      ),
    onSuccess: async (record) => {
      keys.current.delete(
        `${record.id}:${record.version}:deliver:${record.deliveryMethod}`,
      );
      setNotice(
        record.deliveryMethod === "email"
          ? "Credential package delivered."
          : "Credential package download is ready.",
      );
      setSelectedExportId(record.id);
      await client.invalidateQueries({
        queryKey: ["career", actor?.tenantId, actor?.id, "credential-exports"],
      });
    },
  });

  if (session.isPending) return <LoadingState label="Checking your access…" />;
  if (session.isError) {
    return <ErrorState message={describeError(session.error)} onRetry={() => void session.refetch()} />;
  }
  if (!actor || !allowed) return <DeniedState />;

  const busy = generate.isPending || deliver.isPending;
  const failure = generate.error ?? deliver.error;

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = [
      ...(effectiveCredentialIds.length > 0
        ? []
        : ["Select at least one credential."]),
      ...(effectiveDelivery !== "email"
        ? []
        : effectiveRecipient.trim()
          ? recipientValid
            ? []
            : ["Enter a valid recipient email."]
          : ["Recipient email is required."]),
    ];
    setProblems(found);
    setNotice(null);
    if (found.length === 0) {
      generate.mutate({
        credentialIds: effectiveCredentialIds,
        format: effectiveFormat,
        deliveryMethod: effectiveDelivery,
        ...(effectiveDelivery === "email"
          ? { recipient: effectiveRecipient.trim() }
          : {}),
      });
    }
  };

  const refresh = () => {
    generate.reset();
    deliver.reset();
    void credentials.refetch();
    void exports.refetch();
  };

  return (
    <div className="space-y-6 py-6" aria-labelledby={headingId}>
      <header>
        <h1 id={headingId} className="text-2xl font-bold text-gray-900">
          Export portable career credentials
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Create a standards-friendly package with issuer metadata, integrity proof,
          and status references.
        </p>
      </header>

      {!online && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You are offline. Credential package changes and delivery are disabled
          until the connection returns.
        </p>
      )}
      {notice && <SuccessState>{notice}</SuccessState>}
      {failure &&
        (isConflict(failure) ? (
          <ConflictState message={describeError(failure)} onRefresh={refresh} />
        ) : (
          <ErrorState message={describeError(failure)} />
        ))}

      {credentials.isPending && <LoadingState label="Loading career credentials…" />}
      {credentials.isError && (
        <ErrorState
          message={describeError(credentials.error)}
          onRetry={() => void credentials.refetch()}
        />
      )}
      {credentials.isSuccess && credentialItems.length === 0 && (
        <EmptyState
          title="No career credentials"
          description="Issue or import a credential before creating a portable package."
        />
      )}

      {credentialItems.length > 0 && (
        <form
          onSubmit={submit}
          noValidate
          className="grid gap-6 rounded-lg border border-gray-200 bg-white p-4 lg:grid-cols-2"
        >
          {problems.length > 0 && (
            <ul role="alert" className="list-disc pl-5 text-sm text-red-700 lg:col-span-2">
              {problems.map((problem) => <li key={problem}>{problem}</li>)}
            </ul>
          )}

          <div className="space-y-4">
            <fieldset>
              <legend className="text-sm font-medium text-gray-800">Credentials to include</legend>
              <div className="mt-2 space-y-2">
                {credentialItems.map((credential) => (
                  <label
                    key={credential.id}
                    className="flex items-start gap-2 rounded border border-gray-200 p-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={effectiveCredentialIds.includes(credential.id)}
                      disabled={busy}
                      onChange={(event) => {
                        setSelectedCredentialIds((current) =>
                          event.target.checked
                            ? [...(current ?? effectiveCredentialIds), credential.id]
                            : (current ?? effectiveCredentialIds).filter(
                                (id) => id !== credential.id,
                              ),
                        );
                      }}
                      className="mt-1"
                    />
                    <span>
                      <CredentialChoice credential={credential} />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm font-medium text-gray-800">
              Package format
              <select
                value={effectiveFormat}
                onChange={(event) =>
                  setFormat(event.target.value as CredentialExportFormat)
                }
                disabled={busy}
                className="mt-1 block w-full rounded border border-gray-300 p-2"
              >
                {CREDENTIAL_EXPORT_FORMATS.map((formatId) => (
                  <option key={formatId} value={formatId}>
                    {formatId}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-medium text-gray-800">
              Delivery
              <select
                value={effectiveDelivery}
                onChange={(event) =>
                  setDeliveryMethod(event.target.value as CredentialDeliveryMethod)
                }
                disabled={busy}
                className="mt-1 block w-full rounded border border-gray-300 p-2"
              >
                {CREDENTIAL_DELIVERY_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </label>

            {effectiveDelivery === "email" && (
              <label className="block text-sm font-medium text-gray-800">
                Recipient email
                <input
                  type="email"
                  value={effectiveRecipient}
                  onChange={(event) => setRecipient(event.target.value)}
                  disabled={busy}
                  className="mt-1 block w-full rounded border border-gray-300 p-2"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={busy || !online}
              className="rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {generate.isPending
                ? "Generating…"
                : selectedExport
                  ? "Generate another package"
                  : "Generate credential package"}
            </button>
          </div>

          <div>
            <h2 className="text-base font-semibold text-gray-900">Package preview</h2>
            {selectedExport ? (
              <div className="mt-2">
                <PackagePreview packageData={selectedExport.package} />
              </div>
            ) : (
              <p className="mt-2 text-sm text-gray-600">
                Generate a package to preview issuer metadata and integrity proof.
              </p>
            )}
          </div>
        </form>
      )}

      {exports.isPending && <LoadingState label="Loading credential packages…" />}
      {exports.isError && (
        <ErrorState
          message={describeError(exports.error)}
          onRetry={() => void exports.refetch()}
        />
      )}
      {exports.isSuccess && exportRecords.length === 0 && (
        <EmptyState
          title="No credential exports"
          description="Generate your first portable credential package."
        />
      )}

      {exportRecords.length > 0 && (
        <section
          aria-labelledby="credential-export-versions"
          className="rounded-lg border border-gray-200 bg-white p-4"
        >
          <h2 id="credential-export-versions" className="text-base font-semibold text-gray-900">
            Credential packages
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {exportRecords.map((record) => (
              <button
                key={record.id}
                type="button"
                onClick={() => {
                  setSelectedExportId(record.id);
                  setSelectedCredentialIds(record.credentialIds);
                  setFormat(record.format);
                  setDeliveryMethod(record.deliveryMethod);
                  setRecipient(record.recipient ?? "");
                }}
                aria-pressed={record.id === selectedExport?.id}
                className="rounded border border-gray-300 px-3 py-2 text-sm font-medium"
              >
                {record.package.format.toUpperCase()} · v{record.version}
              </button>
            ))}
          </div>

          {selectedExport && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-gray-200 pt-4">
              <button
                type="button"
                disabled={busy || !online || !recipientValid}
                onClick={() => deliver.mutate(selectedExport)}
                className="rounded bg-gray-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {deliver.isPending
                  ? "Delivering…"
                  : effectiveDelivery === "email"
                    ? "Deliver by email"
                    : "Prepare download"}
              </button>
              {selectedExport.downloadUrl && (
                <a
                  href={selectedExport.downloadUrl}
                  download
                  className="rounded border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-700"
                >
                  Download credential package
                </a>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
