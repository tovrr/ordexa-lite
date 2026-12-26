"use client";

import { Download } from "lucide-react";

import { downloadCsv } from "@/lib/csv";
import {
  buildDashboardReport,
  type ReportStat,
} from "@/lib/dashboard-report";
import { revenueByRange, type Order } from "@/lib/mock-data";
import { Button } from "@/components/ui/button";
import { useChartRange } from "@/components/dashboard/chart-range";
import { statusLabels } from "@/components/dashboard/orders-columns";

export interface DownloadReportButtonProps {
  stats: ReportStat[];
  orders: Order[];
}

/** Downloads what the dashboard shows as a CSV file, built in the browser. */
export function DownloadReportButton({
  stats,
  orders,
}: DownloadReportButtonProps) {
  const [range] = useChartRange();

  return (
    <Button
      onClick={() =>
        downloadCsv(
          `ordexa-report-${range}.csv`,
          buildDashboardReport({
            stats,
            revenue: revenueByRange[range],
            orders,
            statusLabels,
          })
        )
      }
    >
      <Download />
      Download report
    </Button>
  );
}
