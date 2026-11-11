"use client";

import { useEffect } from "react";

export default function PerformanceGuard() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof Performance === "undefined") return;

    const originalMeasure = Performance.prototype.measure;
    Performance.prototype.measure = function (
      ...args: Parameters<typeof originalMeasure>
    ) {
      try {
        return originalMeasure.apply(this, args);
      } catch (error) {
        if (
          error instanceof TypeError &&
          /cannot have a negative time stamp/i.test(error.message)
        ) {
          return undefined as unknown as PerformanceMeasure;
        }
        throw error;
      }
    };

    return () => {
      Performance.prototype.measure = originalMeasure;
    };
  }, []);

  return null;
}