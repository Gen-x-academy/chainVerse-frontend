"use client";

import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { CAREER_ENTITIES, config } from "@/src/features/career/contexts/contexts";

export default function Page() {
  return (
    <CareerScreen config={config}>
      {() => (
        <ul className="grid gap-3 sm:grid-cols-2">
          {CAREER_ENTITIES.map((entity) => (
            <li key={entity.name} className="rounded-lg border border-gray-200 p-4 text-sm">
              <h2 className="font-semibold capitalize">{entity.name}</h2>
              <p>Context: {entity.context} · Owner: {entity.owner} · Id prefix: {entity.idPrefix}</p>
              <p>States: {entity.states.join(", ")}</p>
              <p>{entity.invariants.join(" ")}</p>
            </li>
          ))}
        </ul>
      )}
    </CareerScreen>
  );
}
