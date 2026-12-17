"use client";

import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { buildExport, config, EXPORT_SECTIONS } from "@/src/features/career/export/export";
import type { CareerRecord } from "@/src/features/career/shared/workflow";

async function download(record: CareerRecord) {
  const data = (record.data ?? {}) as Record<string, unknown>;
  const selected = EXPORT_SECTIONS.filter((section) => record[section] === true);
  const file = await buildExport(data, selected, String(record.createdAt));
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "career-profile.json";
  link.click();
  URL.revokeObjectURL(url);
}

export default function Page() {
  return (
    <CareerScreen config={config}>
      {(records, actor) => (
        <ul className="space-y-2">
          {records.filter((record) => record.ownerId === actor.id).map((record) => (
            <li key={record.id}>
              <button type="button" className="text-sm underline" onClick={() => void download(record)}>
                Download export {record.id}
              </button>
            </li>
          ))}
        </ul>
      )}
    </CareerScreen>
  );
}
