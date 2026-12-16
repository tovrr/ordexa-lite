// Error handling: the dashboard error boundary, the root global-error and the
// 404 page. Server-render checks plus source guards; no text is changed here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const render = (el) => renderToStaticMarkup(el);
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// Walk a React element tree and collect every element matching `pred`.
const find = (node, pred, out = []) => {
  if (Array.isArray(node)) node.forEach((n) => find(n, pred, out));
  else if (node && typeof node === "object" && node.props) {
    if (pred(node)) out.push(node);
    find(node.props.children, pred, out);
  }
  return out;
};

test("dashboard error boundary renders message, retry and a link home, without a digest", async () => {
  const { default: DashboardError } = await import("@/app/(dashboard)/error.tsx");
  const html = render(createElement(DashboardError, { error: new Error("boom"), reset() {} }));
  assert.match(html, /Something went wrong/);
  assert.match(html, /Try again/);
  assert.match(html, /href="\/"/);
  assert.match(html, /Back to dashboard/);
  assert.doesNotMatch(html, /Error digest/);
  assert.doesNotMatch(html, /boom/, "the raw error message must not leak to the page");
});

test("dashboard error boundary shows the digest when there is one", async () => {
  const { default: DashboardError } = await import("@/app/(dashboard)/error.tsx");
  const error = Object.assign(new Error("boom"), { digest: "abc123" });
  const html = render(createElement(DashboardError, { error, reset() {} }));
  assert.match(html, /Error digest: abc123/);
});

test("dashboard error boundary: Try again calls reset", async () => {
  const { default: DashboardError } = await import("@/app/(dashboard)/error.tsx");
  let calls = 0;
  const tree = DashboardError({ error: new Error("x"), reset: () => calls++ });
  const retry = find(tree, (n) => typeof n.props.onClick === "function");
  assert.equal(retry.length, 1);
  retry[0].props.onClick();
  assert.equal(calls, 1);
});

test("global error renders its own html/body, digest or fallback, and a retry button", async () => {
  const { default: GlobalError } = await import("@/app/global-error.tsx");
  const withDigest = render(
    createElement(GlobalError, { error: Object.assign(new Error("x"), { digest: "d9" }), reset() {} }),
  );
  assert.match(withDigest, /<html lang="en">/);
  assert.match(withDigest, /<body/);
  assert.match(withDigest, /Something went wrong/);
  assert.match(withDigest, /Error digest: d9/);
  assert.match(withDigest, /Try again/);
  const without = render(createElement(GlobalError, { error: new Error("secret"), reset() {} }));
  assert.match(without, /An unexpected application error occurred\./);
  assert.doesNotMatch(without, /secret/);
});

test("global error: Try again calls reset", async () => {
  const { default: GlobalError } = await import("@/app/global-error.tsx");
  let calls = 0;
  const tree = GlobalError({ error: new Error("x"), reset: () => calls++ });
  const btn = find(tree, (n) => n.type === "button");
  assert.equal(btn.length, 1);
  btn[0].props.onClick();
  assert.equal(calls, 1);
});

test("error boundaries are client components; the 404 stays a server component (source)", () => {
  for (const p of ["app/global-error.tsx", "app/(dashboard)/error.tsx"]) {
    assert.match(src(p), /^"use client";/, `${p} must start with "use client"`);
  }
  assert.doesNotMatch(src("app/not-found.tsx"), /"use client"/);
});

test("404 page is chrome-free and offers exactly one way back", async () => {
  const { default: NotFound } = await import("@/app/not-found.tsx");
  const html = render(createElement(NotFound));
  assert.match(html, /<h1[^>]*>Page not found<\/h1>/);
  assert.match(html, />404</);
  assert.doesNotMatch(html, /data-sidebar|<nav/);
  assert.equal((html.match(/<a /g) ?? []).length, 1);
});
