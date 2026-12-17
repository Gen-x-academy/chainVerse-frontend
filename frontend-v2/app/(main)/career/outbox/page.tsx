"use client";

import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { config } from "@/src/features/career/outbox/outbox";

export default function Page() {
  return <CareerScreen config={config} />;
}
