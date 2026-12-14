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
