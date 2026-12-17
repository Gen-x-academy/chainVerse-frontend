"use client";

import { useState } from "react";
import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { ACTIVITY_CATEGORIES, config, filterActivity } from "@/src/features/career/activity/activity";

export default function Page() {
  const [category, setCategory] = useState("all");
  return (
    <CareerScreen config={config}>
      {(records) => (
        <section aria-label="Filtered activity" className="space-y-2 text-sm">
          <label className="block font-medium">
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="ml-2 rounded border border-gray-300 p-1">
              {ACTIVITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <p role="status">{filterActivity(records, { category }).length} matching actions</p>
          <ul>
            {filterActivity(records, { category }).map((r) => <li key={r.id}>{String(r.action)} — {String(r.at)}</li>)}
          </ul>
        </section>
      )}
    </CareerScreen>
  );
}
