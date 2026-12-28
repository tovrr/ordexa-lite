import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime.js";

// Nothing on screen may look like a link and lead nowhere. These read the
// server-rendered HTML; the menus that only exist once opened (user menu, ⌘K
// palette) are checked in tests/mobile.test.mjs.

const render = (el) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: { push() {}, prefetch() {} } },
      createElement(PathnameContext.Provider, { value: "/" }, el),
    ),
  );

const hrefs = (html) => [...html.matchAll(/<a\b[^>]*?\bhref="([^"]*)"/g)].map((m) => m[1]);

const loginHtml = async () => {
  const { default: LoginPage } = await import("@/app/(auth)/login/page.tsx");
  return render(createElement(LoginPage));
};

const sidebarHtml = async () => {
  const { SidebarProvider } = await import("@/components/ui/sidebar.tsx");
  const { AppSidebar } = await import("@/components/layout/app-sidebar.tsx");
  return render(createElement(SidebarProvider, null, createElement(AppSidebar)));
};

test('login: no "Forgot password?" without a page to open', async () => {
  const html = await loginHtml();
  assert.doesNotMatch(html, /Forgot password/);
  assert.match(html, /<label[^>]*for="password"/, "the password field stays");
});

test('login: no "Sign up" without a page to open', async () => {
  const html = await loginHtml();
  assert.doesNotMatch(html, /Sign up|have an account/);
  assert.match(html, /type="submit"/, "the sign-in button stays");
  assert.deepEqual(hrefs(html), [], "the sign-in page has no link left");
});

test('sidebar: no "Support" entry and no empty "General" section', async () => {
  const html = await sidebarHtml();
  assert.doesNotMatch(html, />(Support|General)</);
  assert.match(html, />Dashboard</);
});

test("sidebar: every link opens the dashboard or an external https page", async () => {
  const found = hrefs(await sidebarHtml());
  assert.ok(found.length > 1, "no sidebar link found");
  assert.deepEqual(found.filter((h) => h !== "/" && !h.startsWith("https://")), []);
});
