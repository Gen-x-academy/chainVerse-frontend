"use client";

import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { config, loadCareerPolicy } from "@/src/features/career/policy/policy";

// Next.js inlines NEXT_PUBLIC_ variables only when each is named literally.
const { policy, problems } = loadCareerPolicy({
  NEXT_PUBLIC_CAREER_ENABLED: process.env.NEXT_PUBLIC_CAREER_ENABLED,
  NEXT_PUBLIC_CAREER_MAX_APPLICATIONS: process.env.NEXT_PUBLIC_CAREER_MAX_APPLICATIONS,
  NEXT_PUBLIC_CAREER_MAX_FILE_BYTES: process.env.NEXT_PUBLIC_CAREER_MAX_FILE_BYTES,
  NEXT_PUBLIC_CAREER_REQUESTS_PER_MINUTE: process.env.NEXT_PUBLIC_CAREER_REQUESTS_PER_MINUTE,
  NEXT_PUBLIC_CAREER_RETENTION_DAYS: process.env.NEXT_PUBLIC_CAREER_RETENTION_DAYS,
});

export default function Page() {
  return (
    <CareerScreen config={config}>
      {() => (
        <section aria-label="Environment defaults" className="text-sm">
          <p>Career features are {policy.enabled ? "enabled" : "disabled"} in this environment.</p>
          {problems.map((problem) => <p key={problem} role="alert">{problem}</p>)}
        </section>
      )}
    </CareerScreen>
  );
}
