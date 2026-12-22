/**
 * CAREER-136: Reference and referral disputes page.
 *
 * Accepts optional referenceId and referralId search params to pre-filter
 * the dispute list to a specific reference or referral record.
 */
import type { Metadata } from "next";
import { ReferenceDisputesView } from "@/src/features/career/reference-disputes";

export const metadata: Metadata = {
  title: "Reference and Referral Disputes",
  description:
    "Manage correction, authorship, relationship, attribution, duplicate, fraud, " +
    "eligibility, payment, and retaliation disputes for professional references and " +
    "employer referrals.",
};

export default async function ReferenceDisputesPage({
  searchParams,
}: {
  searchParams: Promise<{ referenceId?: string; referralId?: string }>;
}) {
  const params = await searchParams;
  return (
    <ReferenceDisputesView
      referenceId={params.referenceId}
      referralId={params.referralId}
    />
  );
}
