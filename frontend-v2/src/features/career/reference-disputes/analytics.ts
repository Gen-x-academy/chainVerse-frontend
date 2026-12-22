/**
 * CAREER-136: Privacy-safe analytics for reference and referral disputes.
 *
 * Only opaque ids, event names, and non-PII enum values are emitted.
 * Narratives, identity evidence, contact details, and payment information
 * must never reach analytics.
 */
import {
  emitCareerAnalytics,
  sanitizeCareerAnalyticsEvent,
} from "@/src/features/career/shared/CareerUiPrimitives";
import type { ReferenceDisputeType, ReferenceDisputeStatus } from "./types";

export function emitDisputeFiled(opaqueId: string, type: ReferenceDisputeType, tenantScope: string) {
  emitCareerAnalytics(
    sanitizeCareerAnalyticsEvent({
      event: "reference_dispute.filed",
      opaqueId,
      tenantScope,
      category: type,
    }),
  );
}

export function emitDisputeTransition(
  opaqueId: string,
  fromStatus: ReferenceDisputeStatus,
  toStatus: ReferenceDisputeStatus,
  tenantScope: string,
) {
  emitCareerAnalytics(
    sanitizeCareerAnalyticsEvent({
      event: "reference_dispute.transition",
      opaqueId,
      tenantScope,
      outcome: `${fromStatus}_to_${toStatus}`,
    }),
  );
}

export function emitDisputeRemedied(opaqueId: string, tenantScope: string) {
  emitCareerAnalytics(
    sanitizeCareerAnalyticsEvent({
      event: "reference_dispute.remedied",
      opaqueId,
      tenantScope,
    }),
  );
}
