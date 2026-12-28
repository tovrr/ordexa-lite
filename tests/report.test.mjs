// The "Download report" CSV: what a spreadsheet will read from it.
import test from "node:test";
import assert from "node:assert/strict";

import { toCsv } from "@/lib/csv.ts";
import { buildDashboardReport } from "@/lib/dashboard-report.ts";
import { dashboardStats, orders, revenueByRange } from "@/lib/mock-data.ts";
import { statusLabels } from "@/components/dashboard/orders-columns.tsx";

// A small RFC 4180 reader, so assertions are about cells, not about quoting.
function parse(csv) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (quoted) {
      if (c === '"' && csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\r" && csv[i + 1] === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
      i++;
    } else cell += c;
  }
  return rows;
}

// The report's blocks, which are separated by an empty line.
function sections(csv) {
  const out = [[]];
  for (const row of parse(csv)) {
    if (row.length === 1 && row[0] === "") out.push([]);
    else out.at(-1).push(row);
  }
  return out;
}

test("csv: commas, quotes, line breaks, semicolons and accents survive a round trip", () => {
  const row = ["Lee, Jackson", 'the "best"', "two\nlines", "cr\r\nlf", "a;b", "Zoë Lefèvre — 5 €"];
  assert.deepEqual(parse(toCsv([row])), [row]);
  assert.equal(toCsv([['a "b"', "c,d"]]), '"a ""b""","c,d"\r\n');
});

test("csv: missing values are empty cells, numbers stay numbers", () => {
  assert.equal(toCsv([[undefined, null, "", 0, -12.5, 1024]]), ",,,0,-12.5,1024\r\n");
  assert.equal(toCsv([]), "");
});

test("csv: text a spreadsheet would run as a formula is neutralised", () => {
  const hostile = [
    "=1+1",
    '=HYPERLINK("https://example.com","x")',
    "+1+cmd|' /C calc'!A0",
    "-1+1",
    "-2*3",
    "@SUM(A1:A2)",
    " =1+1",
    "\t=1+1",
    "\r=1+1",
    "\n=1+1",
    "＝1+1",
  ];
  for (const value of hostile) {
    assert.deepEqual(parse(toCsv([[value]])), [[`'${value}`]], JSON.stringify(value));
  }
});

test("csv: signed numbers and percentages, and ordinary text, are left alone", () => {
  const plain = ["+20.1%", "-0.4%", "+3", "-12.50", "$45,231.89", "a=b", "me@example.com", "ORD-7241"];
  assert.deepEqual(parse(toCsv([plain])), [plain]);
});

for (const range of ["7d", "30d", "90d"]) {
  test(`report ${range}: every KPI, revenue point and order of the dashboard`, () => {
    const revenue = revenueByRange[range];
    const [kpis, points, rows] = sections(
      buildDashboardReport({ stats: dashboardStats, revenue, orders, statusLabels }),
    );
    assert.deepEqual(kpis.slice(1), dashboardStats.map((s) => [s.title, s.value, s.change, s.caption]));
    assert.deepEqual(points.slice(1), revenue.map((p) => [p.date, String(p.revenue)]));
    assert.deepEqual(
      rows.slice(1),
      orders.map((o) => [o.id, o.customer.name, o.customer.email, statusLabels[o.status], String(o.amount), o.date]),
    );
  });
}

// The ranges are views of one series: a day cannot have two amounts.
test("revenue: the 7 and 30 day ranges are the end of the 90 day range", () => {
  assert.equal(revenueByRange["90d"].length, 90);
  for (const [range, days] of [["7d", 7], ["30d", 30]]) {
    assert.deepEqual(revenueByRange[range], revenueByRange["90d"].slice(-days), range);
  }
});

test("report: no data still gives the three header rows", () => {
  const csv = buildDashboardReport({ stats: [], revenue: [], orders: [], statusLabels });
  assert.deepEqual(sections(csv), [
    [["Metric", "Value", "Change", "Period"]],
    [["Date", "Revenue (USD)"]],
    [["Order", "Customer", "Email", "Status", "Amount (USD)", "Date"]],
  ]);
});

test("report: a hostile customer name from a real backend cannot become a formula", () => {
  const order = { ...orders[0], customer: { ...orders[0].customer, name: '=cmd|"/c calc"!A1' } };
  const csv = buildDashboardReport({ stats: [], revenue: [], orders: [order], statusLabels });
  assert.equal(sections(csv)[2][1][1], `'${order.customer.name}`);
});
