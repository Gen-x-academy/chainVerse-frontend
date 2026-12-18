import { apiClient } from "@/src/lib/api-client";
import { careerApi, describeError, isConflict } from "../shared/api";
import type {
  CredentialDeliveryRequest,
  CredentialExportPage,
  CredentialExportRecord,
  CredentialExportRequest,
  PortableCredentialPage,
} from "./types";

export const credentialExportApi = {
  session: careerApi.session,
  credentials: () =>
    apiClient.get<PortableCredentialPage>("/career/credentials"),
  list: () =>
    apiClient.get<CredentialExportPage>("/career/credential-exports"),
  generate: (
    payload: CredentialExportRequest,
    idempotencyKey: string,
  ) =>
    apiClient.post<CredentialExportRecord>(
      "/career/credential-exports",
      payload,
      { idempotencyKey },
    ),
  deliver: (
    exportId: string,
    payload: CredentialDeliveryRequest,
    expectedVersion: number,
    idempotencyKey: string,
  ) =>
    apiClient.post<CredentialExportRecord>(
      `/career/credential-exports/${encodeURIComponent(exportId)}/deliver`,
      payload,
      { idempotencyKey, expectedVersion },
    ),
};

export { describeError, isConflict };
