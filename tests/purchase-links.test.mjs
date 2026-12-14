import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The checkout (Stripe) and the licence/download delivery live in the devforge
// repo, not here. Lite only has to send every "get Pro" entry point to the one
// store URL in config/site.ts. These tests guard that single source of truth.

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const storeUrls = (text) => text.match(/https:\/\/devforge\.systems\/products\/ordexa[^)\s"'>]*/g) ?? [];

test("pro store URL is https, on the ordexa product page, tagged with utm_source", async () => {
  const { siteConfig } = await import("@/config/site.ts");
  const u = new URL(siteConfig.links.pro);
  assert.equal(u.protocol, "https:");
  assert.equal(u.hostname, "devforge.systems");
  assert.equal(u.pathname, "/products/ordexa");
  assert.equal(u.searchParams.get("utm_source"), "ordexa-lite");
});

test("every Pro menu entry opens the store URL externally", async () => {
  const { menuConfig } = await import("@/config/menu.ts");
  const { siteConfig } = await import("@/config/site.ts");
  const items = menuConfig.sections.flatMap((s) => s.items).flatMap((i) => ("items" in i ? i.items : [i]));
  const pro = items.filter((i) => i.badge === "Pro");
  assert.ok(pro.length > 0, "no Pro entries found");
  for (const i of pro) {
    assert.equal(i.href, siteConfig.links.pro, `${i.title} does not link to the store`);
    assert.equal(i.external, true, `${i.title} should be external`);
  }
});

test("README and FUNDING.yml repeat exactly the configured store URL", async () => {
  const { siteConfig } = await import("@/config/site.ts");
  for (const file of ["README.md", ".github/FUNDING.yml"]) {
    const urls = storeUrls(read(file));
    assert.ok(urls.length > 0, `${file} has no store link`);
    for (const url of urls) assert.equal(url, siteConfig.links.pro, `${file} drifted: ${url}`);
  }
});

// Rendered-output checks: what the visitor's browser actually gets, not just config.

test("rendered sidebar: every Pro entry is an anchor to the store, new tab, noreferrer", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  // Private Next paths: if a Next bump moves them, update these two imports only.
  const { PathnameContext } = await import("next/dist/shared/lib/hooks-client-context.shared-runtime.js");
  const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime.js");
  const { SidebarProvider } = await import("@/components/ui/sidebar.tsx");
  const { AppSidebar } = await import("@/components/layout/app-sidebar.tsx");
  const { menuConfig } = await import("@/config/menu.ts");
  const { siteConfig } = await import("@/config/site.ts");

  const html = renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: { push() {}, prefetch() {} } },
      createElement(
        PathnameContext.Provider,
        { value: "/" },
        createElement(SidebarProvider, null, createElement(AppSidebar)),
      ),
    ),
  );

  const proCount = menuConfig.sections
    .flatMap((s) => s.items)
    .flatMap((i) => ("items" in i ? i.items : [i]))
    .filter((i) => i.badge === "Pro").length;
  assert.ok(proCount > 0, "no Pro entries found");
  const anchors = [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
  const store = anchors.filter((a) => a.includes(`href="${siteConfig.links.pro.replace(/&/g, "&amp;")}"`));
  assert.equal(store.length, proCount, "rendered store anchors differ from Pro entries");
  for (const a of store) {
    assert.match(a, /target="_blank"/);
    assert.match(a, /rel="noreferrer"/);
  }
});
