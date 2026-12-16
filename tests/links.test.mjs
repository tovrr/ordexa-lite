import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Dead-link and sitemap guards. Offline: no request leaves the machine, the
// external links are checked for shape only (https, parsable, no doubled scheme).

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

const walk = (dir) =>
  readdirSync(path.join(root, dir)).flatMap((f) => {
    const rel = path.posix.join(dir, f);
    return statSync(path.join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });

// Route URL of each app/**/page.tsx ("(group)" segments do not count).
const routes = new Set(
  walk("app")
    .filter((f) => /\/page\.tsx$/.test(f))
    .map(
      (f) =>
        "/" +
        f
          .replace(/^app\//, "")
          .replace(/\/?page\.tsx$/, "")
          .split("/")
          .filter((s) => s && !/^\(.*\)$/.test(s))
          .join("/"),
    ),
);

const menuLinks = async () => {
  const { menuConfig } = await import("@/config/menu.ts");
  return menuConfig.sections.flatMap((s) => s.items).flatMap((i) => ("items" in i ? i.items : [i]));
};

test("routes: the demo has the dashboard and the login page", () => {
  assert.ok(routes.has("/"), [...routes].join());
  assert.ok(routes.has("/login"), [...routes].join());
});

test("menu: every internal link is an existing route, `#` is the only placeholder", async () => {
  for (const i of await menuLinks()) {
    if (/^https?:\/\//.test(i.href)) continue;
    assert.ok(i.href === "#" || routes.has(i.href), `${i.title}: ${i.href} is not a route`);
  }
});

test("source: every literal internal href in app/ and components/ is an existing route or `#`", () => {
  const files = [...walk("app"), ...walk("components")].filter((f) => /\.tsx$/.test(f));
  const bad = [];
  for (const f of files) {
    for (const m of read(f).matchAll(/href=["']([^"']+)["']/g)) {
      const h = m[1];
      if (h === "#" || /^https?:\/\//.test(h)) continue;
      if (!routes.has(h.split(/[?#]/)[0])) bad.push(`${f}: ${h}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("external links: README, FUNDING.yml, config and sources are parsable https URLs", () => {
  const files = ["README.md", "CHANGELOG.md", ".github/FUNDING.yml", "config/site.ts", "config/menu.ts", ...walk("components"), ...walk("app")];
  const bad = [];
  for (const f of files) {
    if (!/\.(md|ya?ml|tsx?)$/.test(f)) continue;
    for (const m of read(f).matchAll(/https?:\/\/[^\s)"'>`\]]+/g)) {
      const raw = m[0].replace(/[.,;]+$/, "");
      let u;
      try {
        u = new URL(raw);
      } catch {
        bad.push(`${f}: unparsable ${raw}`);
        continue;
      }
      if (u.protocol !== "https:" && !["localhost", "127.0.0.1", "www.w3.org"].includes(u.hostname)) bad.push(`${f}: not https ${raw}`);
      if (/https?:\/\/.*https?:\/\//.test(raw)) bad.push(`${f}: doubled scheme ${raw}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("README: relative links and images point to files that exist", () => {
  const readme = read("README.md");
  const bad = [];
  for (const m of readme.matchAll(/\]\(([^)\s]+)\)/g)) {
    const t = m[1];
    if (/^(https?:|mailto:|#)/.test(t)) continue;
    if (!existsSync(path.join(root, t.split("#")[0]))) bad.push(t);
  }
  for (const m of readme.matchAll(/<img[^>]*src="([^"]+)"/g)) {
    if (!/^https?:/.test(m[1]) && !existsSync(path.join(root, m[1]))) bad.push(m[1]);
  }
  assert.deepEqual(bad, []);
});

test("sitemap: absolute URLs on the site host, unique, no query, each one an existing route", async () => {
  const { default: sitemap } = await import("@/app/sitemap.ts");
  const { siteConfig } = await import("@/config/site.ts");
  const urls = sitemap().map((e) => e.url);
  assert.ok(urls.length > 0);
  assert.equal(new Set(urls).size, urls.length, "duplicate sitemap URL");
  for (const url of urls) {
    const u = new URL(url);
    assert.equal(u.origin, new URL(siteConfig.url).origin);
    assert.ok(routes.has(u.pathname.replace(/(.)\/$/, "$1")), `${url} is not a route`);
    assert.equal(u.search + u.hash, "");
  }
  assert.ok(urls.includes(new URL("/", siteConfig.url).href), "home missing from sitemap");
});

test("sitemap: lists exactly the public routes", async () => {
  const { default: sitemap } = await import("@/app/sitemap.ts");
  const listed = new Set(sitemap().map((e) => new URL(e.url).pathname.replace(/(.)\/$/, "$1")));
  assert.deepEqual([...listed].sort(), [...routes].sort());
});

test("sitemap: static export (trailingSlash: true) lists the final /login/ URL, default build does not", async () => {
  const { default: sitemap } = await import("@/app/sitemap.ts");
  const { siteConfig } = await import("@/config/site.ts");
  const prev = process.env.STATIC_EXPORT;
  try {
    process.env.STATIC_EXPORT = "1";
    const urls = sitemap().map((e) => e.url);
    assert.ok(urls.includes(new URL("/login/", siteConfig.url).href), urls.join());
    assert.ok(urls.includes(new URL("/", siteConfig.url).href));
    assert.ok(!urls.includes(new URL("/login", siteConfig.url).href));
    delete process.env.STATIC_EXPORT;
    assert.ok(sitemap().map((e) => e.url).includes(new URL("/login", siteConfig.url).href));
  } finally {
    if (prev === undefined) delete process.env.STATIC_EXPORT;
    else process.env.STATIC_EXPORT = prev;
  }
});

test("robots: allows crawling and points at the sitemap URL", async () => {
  const { default: robots } = await import("@/app/robots.ts");
  const { siteConfig } = await import("@/config/site.ts");
  const r = robots();
  assert.equal(r.sitemap, new URL("/sitemap.xml", siteConfig.url).href);
  assert.equal(r.rules.userAgent, "*");
  assert.equal(r.rules.allow, "/");
});
