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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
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
    <Tabs value={range} onValueChange={(value) => setRange(value as ChartRange)}>
      <Card>
        {/* Below `sm` the tabs go under the text, which they would squeeze. */}
        <CardHeader className="border-b max-sm:has-data-[slot=card-action]:grid-cols-1">
          <CardTitle>Revenue</CardTitle>
          <CardDescription>
            {formatCurrency(total, { maximumFractionDigits: 0 })} total for the
            last {ranges.find((r) => r.value === range)?.label}
          </CardDescription>
          <CardAction className="max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-3 max-sm:mt-1.5 max-sm:justify-self-start">
            <TabsList>
              {ranges.map((r) => (
                <TabsTrigger key={r.value} value={r.value}>
                  {r.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </CardAction>
        </CardHeader>
        <CardContent className="pt-6">
          {/* One panel that follows the range, so the plot is not remounted.
              Not a tab stop itself: the plot inside already is one. */}
          <TabsContent value={range} tabIndex={undefined}>
            <RevenueChartPlot data={data} />
          </TabsContent>
        </CardContent>
      </Card>
    </Tabs>
  );
}
