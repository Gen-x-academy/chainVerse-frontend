"use client";

import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { config } from "@/src/features/career/public-profile/public-profile";

export default function Page() {
  return <CareerScreen config={config} />;
}
