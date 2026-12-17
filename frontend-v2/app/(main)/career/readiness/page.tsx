"use client";

import { useState } from "react";
import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { assessReadiness, config } from "@/src/features/career/readiness/readiness";

export default function Page() {
  const [now] = useState(() => Date.now());
  return (
    <CareerScreen config={config}>
      {(records) => {
        const { overall, checks } = assessReadiness(records, now);
        return (
          <section aria-label="Readiness summary" className="text-sm">
            <p role="status">Overall: {overall}</p>
            <ul>{checks.map((c) => <li key={c.id}>{c.id}: {c.status}{c.required ? " (required)" : ""}</li>)}</ul>
          </section>
        );
      }}
    </CareerScreen>
  );
}
