import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";

const render = (el) => renderToStaticMarkup(el);

test("login page renders the form fields and submit button", async () => {
  const { default: LoginPage } = await import("@/app/(auth)/login/page.tsx");
  const html = render(
    createElement(AppRouterContext.Provider, { value: { push() {} } }, createElement(LoginPage)),
  );
  assert.match(html, /Welcome back/);
  assert.match(html, /id="email"/);
  assert.match(html, /id="password"/);
  assert.match(html, /type="password"/);
  assert.match(html, /Sign in/);
  assert.match(html, /novalidate/i);
});

test("404 page renders heading and link back to the dashboard", async () => {
  const { default: NotFound } = await import("@/app/not-found.tsx");
  const html = render(createElement(NotFound));
  assert.match(html, /Page not found/);
  assert.match(html, /href="\/"/);
});

test("dashboard page renders header, KPI cards and recent orders", async () => {
  const { default: Dashboard } = await import("@/app/(dashboard)/page.tsx");
  const { dashboardStats } = await import("@/lib/mock-data.ts");
  const html = render(createElement(Dashboard));
  assert.match(html, /Overview of your store/);
  assert.match(html, /Download report/);
  assert.match(html, /Recent Orders/);
  for (const s of dashboardStats) assert.ok(html.includes(s.title), `missing KPI ${s.title}`);
});

test("dashboard renders the revenue chart card with the plot placeholder, not the plot", async () => {
  const { default: Dashboard } = await import("@/app/(dashboard)/page.tsx");
  const html = render(createElement(Dashboard));
  assert.match(html, /Revenue/);
  assert.match(html, /7 days/);
  assert.match(html, /total for the/);
  // The lazy plot is not part of the server markup: the skeleton stands in for it.
  assert.match(html, /h-\[300px\]/);
  assert.doesNotMatch(html, /recharts-/);
});

test("command menu renders only the trigger until first use (dialog not mounted)", async () => {
  const { CommandMenu } = await import("@/components/layout/command-menu.tsx");
  const html = render(createElement(CommandMenu));
  assert.match(html, /Search\.\.\./);
  assert.doesNotMatch(html, /role="dialog"/);
  assert.doesNotMatch(html, /cmdk-/);
});

test("lazy chunks export the components their dynamic() imports expect", async () => {
  const plot = await import("@/components/dashboard/revenue-chart-plot.tsx");
  assert.equal(typeof plot.RevenueChartPlot, "function");
  const dlg = await import("@/components/layout/command-menu-dialog.tsx");
  assert.equal(typeof dlg.CommandMenuDialog, "function");
});
