"use client";

import * as React from "react";

import type { ChartRange } from "@/lib/mock-data";

type ChartRangeState = [ChartRange, (range: ChartRange) => void];

const ChartRangeContext = React.createContext<ChartRangeState | null>(null);

/** Shares the chart's selected range with the rest of the page. */
export function ChartRangeProvider({ children }: { children: React.ReactNode }) {
  const state = React.useState<ChartRange>("30d");
  return (
    <ChartRangeContext.Provider value={state}>
      {children}
    </ChartRangeContext.Provider>
  );
}

/** The shared range, or a private one outside a {@link ChartRangeProvider}. */
export function useChartRange(): ChartRangeState {
  const local = React.useState<ChartRange>("30d");
  return React.useContext(ChartRangeContext) ?? local;
}
