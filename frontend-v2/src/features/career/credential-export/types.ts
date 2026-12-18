import type { CareerRecord } from "../shared/workflow";

export const CREDENTIAL_EXPORT_FORMATS = ["json", "jwt"] as const;
export type CredentialExportFormat = (typeof CREDENTIAL_EXPORT_FORMATS)[number];

export const CREDENTIAL_DELIVERY_METHODS = ["download", "email"] as const;
export type CredentialDeliveryMethod = (typeof CREDENTIAL_DELIVERY_METHODS)[number];

export type PortableCredentialStatus = "active" | "revoked" | "expired" | "pending_correction";

export interface CredentialIssuer {
  name: string;
  did?: string;
  url?: string;
}

export interface PortableCredential {
  id: string;
  title: string;
  type: string;
  issuer: CredentialIssuer;
  issuedAt: string;
  expiresAt?: string;
  status: PortableCredentialStatus;
  statusReference?: {
    url: string;
    type: "status-list" | "status-reference";
  };
  proof?: {
    type: string;
    purpose: string;
    created: string;
    verificationMethod: string;
  };
}

export interface PortableCredentialPage {
  items: PortableCredential[];
}

export interface CredentialIntegrityProof {
  type: "sha256";
  sha256: string;
}

export interface CredentialPackage {
  context: readonly string[];
  type: readonly string[];
  format: CredentialExportFormat;
  version: "1.0";
  generatedAt: string;
  issuer: CredentialIssuer;
  credentials: readonly PortableCredential[];
  integrityProof: CredentialIntegrityProof;
  statusReferences: readonly {
    credentialId: string;
    url: string;
    type: "status-list" | "status-reference";
  }[];
}

export interface CredentialExportRecord extends CareerRecord {
  credentialIds: string[];
  format: CredentialExportFormat;
  deliveryMethod: CredentialDeliveryMethod;
  recipient?: string;
  package: CredentialPackage;
  downloadUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CredentialExportPage {
  items: CredentialExportRecord[];
  nextCursor?: string | null;
}

export interface CredentialExportRequest {
  credentialIds: string[];
  format: CredentialExportFormat;
  deliveryMethod: CredentialDeliveryMethod;
  recipient?: string;
}

export interface CredentialDeliveryRequest {
  deliveryMethod: CredentialDeliveryMethod;
  recipient?: string;
}
