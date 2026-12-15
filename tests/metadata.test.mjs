import test from "node:test";
import assert from "node:assert/strict";

test("root metadata: title, description and Open Graph / Twitter tags reuse siteConfig", async () => {
  const { rootMetadata: metadata } = await import("@/config/metadata.ts");
  const { siteConfig } = await import("@/config/site.ts");

  assert.equal(metadata.title.default, siteConfig.name);
  assert.equal(metadata.title.template, `%s | ${siteConfig.name}`);
  assert.equal(metadata.description, siteConfig.description);
  assert.equal(metadata.metadataBase.href, new URL(siteConfig.url).href);

  const og = metadata.openGraph;
  assert.equal(og.type, "website");
  assert.equal(og.siteName, siteConfig.name);
  assert.equal(og.title, siteConfig.name);
  assert.equal(og.description, siteConfig.description);
  assert.equal(og.url, undefined, "og:url would be inherited by every page");

  assert.equal(metadata.twitter.card, "summary");
  assert.equal(metadata.twitter.title, siteConfig.name);
  assert.equal(metadata.twitter.description, siteConfig.description);
  assert.equal(metadata.alternates, undefined, "a root canonical would be inherited by every page");
});

test("site config: absolute https URL, non-empty name, description of a sane length", async () => {
  const { siteConfig } = await import("@/config/site.ts");
  assert.equal(new URL(siteConfig.url).protocol, "https:");
  assert.ok(siteConfig.name.trim().length > 0);
  assert.ok(siteConfig.description.length >= 50 && siteConfig.description.length <= 200);
});

test("page titles stay short and feed the template", async () => {
  const { metadata: login } = await import("@/app/(auth)/login/page.tsx");
  const { metadata: dash } = await import("@/app/(dashboard)/page.tsx");
  for (const m of [login, dash]) {
    assert.equal(typeof m.title, "string");
    assert.ok(m.title.length > 0 && m.title.length <= 40);
    assert.equal(m.openGraph, undefined, "page-level openGraph would shadow the root one");
  }
});
