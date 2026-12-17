"use client";

import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { config, seedCareerData } from "@/src/features/career/seed/seed";

export default function Page() {
  return (
    <CareerScreen config={config}>
      {() => (
        <section aria-label="Preview of seed 1" className="text-sm">
          <ul>
            {seedCareerData(1, 1).map((record) => <li key={record.id}>{String(record.name)}: {record.state}</li>)}
          </ul>
        </section>
      )}
    </CareerScreen>
  );
}
