"use client";

import * as React from "react";
import dynamic from "next/dynamic";

import {
  revenueByRange,
  type ChartRange,
  type RevenuePoint,
} from "@/lib/mock-data";
import { formatCurrency } from "@/lib/utils";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useChartRange } from "@/components/dashboard/chart-range";

/**
 * The plot (and with it all of recharts) lives in its own chunk so the
 * dashboard's first paint doesn't wait for the charting library. The
 * placeholder has the plot's exact height, so nothing shifts on arrival.
 */
const RevenueChartPlot = dynamic(
  () =>
    import("@/components/dashboard/revenue-chart-plot").then(
      (m) => m.RevenueChartPlot
    ),
  { ssr: false, loading: () => <Skeleton className="h-[300px] w-full" /> }
);

/** Range switcher options shown in the card header. */
const ranges: { value: ChartRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

/**
 * Large revenue area chart with a 7/30/90-day range switcher.
 *
 * Data comes from `revenueByRange` in `lib/mock-data.ts`; swap that import
 * for your API and the chart works unchanged as long as the data satisfies
 * `RevenuePoint[]`.
 */
export function RevenueChart() {
  const [range, setRange] = useChartRange();
  const data: RevenuePoint[] = revenueByRange[range];

  const total = React.useMemo(
    () => data.reduce((sum, point) => sum + point.revenue, 0),
    [data]
  );

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>Revenue</CardTitle>
        <CardDescription>
          {formatCurrency(total, { maximumFractionDigits: 0 })} total for the
          last {ranges.find((r) => r.value === range)?.label}
        </CardDescription>
        <CardAction>
          <Tabs
            value={range}
            onValueChange={(value) => setRange(value as ChartRange)}
          >
            <TabsList>
              {ranges.map((r) => (
                <TabsTrigger key={r.value} value={r.value}>
                  {r.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <CardContent className="pt-6">
        <RevenueChartPlot data={data} />
      </CardContent>
    </Card>
  );
}
