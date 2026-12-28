import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";

const render = (el) => renderToStaticMarkup(el);
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

// --- Contrast (WCAG 2.x AA, 4.5:1 for text) computed from the OKLCH tokens ---
function block(sel) {
  const esc = sel.replace(/\./g, "\\.");
  const m = css.match(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, "m"));
  assert.ok(m, `missing CSS block ${sel}`);
  const out = {};
  for (const [, k, v] of m[1].matchAll(/--([\w-]+):\s*([^;]+);/g)) out[k] = v.trim();
  return out;
}
function toLinearRgb(value) {
  const m = value.match(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)/);
  assert.ok(m, `not an opaque oklch() colour: ${value}`);
  const L = +m[1], C = +m[2], h = (+m[3] * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ].map((x) => Math.min(1, Math.max(0, x)));
}
const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
function ratio(fg, bg) {
  const x = luminance(toLinearRgb(fg)), y = luminance(toLinearRgb(bg));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const PAIRS = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "muted"],
  ["muted-foreground", "sidebar"],
  ["muted-foreground", "popover"],
  ["destructive", "background"],
  ["destructive", "card"],
  ["primary-foreground", "primary"],
  ["destructive-foreground", "destructive"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-primary-foreground", "sidebar-primary"],
  ["sidebar-accent-foreground", "sidebar-accent"],
];

for (const preset of ["", "emerald", "orange", "rose"]) {
  for (const mode of ["light", "dark"]) {
    test(`text contrast >= 4.5:1 (${preset || "default"} / ${mode})`, () => {
      const tokens = { ...block(":root") };
      if (mode === "dark") Object.assign(tokens, block(".dark"));
      if (preset) {
        Object.assign(tokens, block(mode === "dark" ? `.dark.theme-${preset}` : `.theme-${preset}`));
      }
      for (const [fg, bg] of PAIRS) {
        const r = ratio(tokens[fg], tokens[bg]);
        assert.ok(r >= 4.5, `--${fg} on --${bg} is ${r.toFixed(2)}:1`);
      }
    });
  }
}

// --- Form labels and error association ---
const loginHtml = async () => {
  const { LoginForm } = await import("@/components/auth/login-form.tsx");
  return render(createElement(AppRouterContext.Provider, { value: { push() {} } }, createElement(LoginForm)));
};

test("login fields are each labelled by a <label for>", async () => {
  const html = await loginHtml();
  assert.match(html, /<label[^>]*for="email"/);
  assert.match(html, /<label[^>]*for="password"/);
  assert.match(html, /<input[^>]*id="email"/);
  assert.match(html, /<input[^>]*id="password"/);
});

test("pristine login form has no dangling aria-describedby", async () => {
  assert.doesNotMatch(await loginHtml(), /aria-describedby/);
});

test("login error messages are announced and tied to their inputs (source)", () => {
  const src = readFileSync(new URL("../components/auth/login-form.tsx", import.meta.url), "utf8");
  for (const field of ["email", "password"]) {
    assert.ok(src.includes(`aria-describedby={errors.${field} ? "${field}-error" : undefined}`), `${field} describedby`);
    assert.match(src, new RegExp(`<p id="${field}-error" role="alert"`));
  }
});

// --- Keyboard / accessible names ---
test("search trigger keeps an accessible name below the sm breakpoint", async () => {
  const { CommandMenu } = await import("@/components/layout/command-menu.tsx");
  const html = render(createElement(CommandMenu));
  // Visible from `sm`, screen-reader-only before it — never display:none.
  assert.match(html, /<span class="sr-only sm:not-sr-only sm:inline-flex">Search\.\.\.<\/span>/);
  assert.doesNotMatch(html, /hidden sm:inline-flex">Search/);
});

test("command palette input has an accessible name, not just a placeholder", () => {
  const src = readFileSync(new URL("../components/layout/command-menu-dialog.tsx", import.meta.url), "utf8");
  assert.match(src, /aria-label="Type a command or search\.\.\."/);
});

test("icon-only header buttons expose a text alternative", async () => {
  const { Notifications } = await import("@/components/layout/notifications.tsx");
  const { ThemeToggle } = await import("@/components/layout/theme-toggle.tsx");
  const { UserNav } = await import("@/components/layout/user-nav.tsx");
  assert.match(render(createElement(Notifications)), /sr-only">Notifications/);
  assert.match(render(createElement(ThemeToggle)), /sr-only">Toggle theme/);
  assert.match(render(createElement(UserNav, { variant: "header" })), /sr-only">Open user menu/);
});

// --- Sort state (the clicks are covered in tests/mobile.test.mjs) ---
test("orders table: only the column with a sort button has aria-sort", async () => {
  const { DataTable } = await import("@/components/shared/data-table.tsx");
  const { recentOrdersColumns } = await import("@/components/dashboard/orders-columns.tsx");
  const { orders } = await import("@/lib/mock-data.ts");
  const html = render(createElement(DataTable, { columns: recentOrdersColumns, data: orders }));
  const heads = [...html.matchAll(/<th\b([^>]*)>(.*?)<\/th>/g)].map(([, attrs, body]) => ({
    name: body.replace(/<[^>]+>/g, ""),
    sort: attrs.match(/aria-sort="([^"]*)"/)?.[1] ?? null,
    button: body.includes("<button"),
  }));
  assert.deepEqual(heads, [
    { name: "Order", sort: null, button: false },
    { name: "Customer", sort: null, button: false },
    { name: "Status", sort: null, button: false },
    { name: "Amount", sort: "none", button: true },
    { name: "Actions", sort: null, button: false },
  ]);
});
