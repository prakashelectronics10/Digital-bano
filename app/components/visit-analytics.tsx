"use client";

import { useEffect } from "react";
import { startVisitAnalytics } from "../lib/visit-analytics-client";

export function VisitAnalytics() {
  useEffect(startVisitAnalytics, []);
  return null;
}
