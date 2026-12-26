import { toCsv } from "@/lib/csv";
import type { Order, OrderStatus, RevenuePoint, Stat } from "@/lib/mock-data";

/** The parts of a KPI tile that go into the report (no icon: serializable). */
export type ReportStat = Pick<Stat, "title" | "value" | "change" | "caption">;

export interface DashboardReportData {
  stats: ReportStat[];
  /** The series of the range currently shown by the chart. */
  revenue: RevenuePoint[];
  orders: Order[];
  statusLabels: Record<OrderStatus, string>;
}

/**
 * The dashboard as one CSV: KPIs, revenue, recent orders, separated by an
 * empty line. Amounts are plain numbers so a spreadsheet can add them up.
 */
export function buildDashboardReport({
  stats,
  revenue,
  orders,
  statusLabels,
}: DashboardReportData): string {
  return toCsv([
    ["Metric", "Value", "Change", "Period"],
    ...stats.map((s) => [s.title, s.value, s.change, s.caption]),
    [],
    ["Date", "Revenue (USD)"],
    ...revenue.map((p) => [p.date, p.revenue]),
    [],
    ["Order", "Customer", "Email", "Status", "Amount (USD)", "Date"],
    ...orders.map((o) => [
      o.id,
      o.customer.name,
      o.customer.email,
      statusLabels[o.status],
      o.amount,
      o.date,
    ]),
  ]);
}
