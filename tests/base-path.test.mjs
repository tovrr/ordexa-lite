// BASE_PATH: the static export served under a path, as GitHub Pages does for a
// repository. Two real exports (with and without the variable) are built in a
// throwaway copy under .next/, so the build used by the other suites and any
// `out/` folder are left alone. No browser, no new dependency.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readBasePath } from "@/config/base-path.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "/ordexa-lite";

// Same rule as the e2e suite: a fresh clone can run `npm test` without a build.
const built = existsSync(path.join(root, ".next", "BUILD_ID"));
const skip = built || process.env.E2E_REQUIRE ? false : "no production build: run `npm run build` first";
if (skip) console.warn(`\n!!! base path exports SKIPPED: ${skip} !!!\n`);

test("BASE_PATH: a missing leading or extra trailing slash is fixed", () => {
  const read = (BASE_PATH) => readBasePath({ STATIC_EXPORT: "1", BASE_PATH });
  for (const v of ["/ordexa-lite", "ordexa-lite", "/ordexa-lite/", "ordexa-lite/", " /ordexa-lite "]) {
    assert.equal(read(v), "/ordexa-lite", JSON.stringify(v));
  }
  assert.equal(read("/a/b/"), "/a/b");
  for (const v of [undefined, "", " ", "/"]) assert.equal(read(v), "", JSON.stringify(v));
});

test("BASE_PATH: a value that is not a URL path is refused with a clear message", () => {
  for (const v of ["https://user.github.io/repo", "C:/Program Files/Git/repo", "/a//b", "/a/../b", "/a b", "/a?b", "/a#b"]) {
    assert.throws(() => readBasePath({ STATIC_EXPORT: "1", BASE_PATH: v }), /Invalid BASE_PATH .*expected a URL path such as "\/ordexa-lite"/, v);
  }
});

test("BASE_PATH: ignored by the regular server build", () => {
  assert.equal(readBasePath({ BASE_PATH: "/ordexa-lite" }), "");
});

const walk = (dir, rel = "") =>
  readdirSync(path.join(dir, rel)).flatMap((f) => {
    const p = path.posix.join(rel, f);
    return statSync(path.join(dir, p)).isDirectory() ? walk(dir, p) : [p];
  });

const exportSite = async (dir, env) => {
  mkdirSync(dir);
  for (const f of ["app", "components", "config", "hooks", "lib", "public", "next.config.ts", "package.json", "postcss.config.mjs", "tsconfig.json"]) {
    if (existsSync(path.join(root, f))) cpSync(path.join(root, f), path.join(dir, f), { recursive: true });
  }
  const childEnv = { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", STATIC_EXPORT: "1", ...env };
  if (!env.BASE_PATH) delete childEnv.BASE_PATH;
  // Set by `node --test` for its own children.
  delete childEnv.NODE_TEST_CONTEXT;
  const child = spawn(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "build"], {
    cwd: dir,
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const code = await new Promise((resolve, reject) => child.once("error", reject).once("close", resolve));
  assert.equal(code, 0, `next build failed:\n${log}`);
  return path.join(dir, "out");
};

// Static host with GitHub Pages' rules: files under `base` only, index.html for
// folders, /login redirects to /login/, 404.html with status 404 otherwise.
const serve = async (out, base) => {
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const rel = pathname.startsWith(`${base}/`) ? pathname.slice(base.length + 1) : null;
    const file = rel === null ? null : path.join(out, rel);
    if (file && statSync(file, { throwIfNoEntry: false })?.isDirectory()) {
      if (!pathname.endsWith("/")) return res.writeHead(301, { location: `${pathname}/` }).end();
      if (existsSync(path.join(file, "index.html"))) return res.end(readFileSync(path.join(file, "index.html")));
    } else if (file && existsSync(file)) {
      return res.end(readFileSync(file));
    }
    return res.writeHead(404).end(rel === null ? "" : readFileSync(path.join(out, "404.html")));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
};

// Every same-site URL a page loads or links to: attributes, the chunk lists in
// the embedded React payload, and url(...) in the stylesheets.
const crawl = async (origin, start) => {
  const seen = new Map();
  const queue = [...start];
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    const res = await fetch(origin + url);
    const body = await res.text();
    seen.set(url, res.status);
    if (res.status !== 200) continue;
    const add = (ref) => {
      const u = new URL(ref.replaceAll("&amp;", "&"), origin + url);
      if (u.origin === origin) queue.push(u.pathname);
    };
    if (url.endsWith("/")) {
      for (const m of body.matchAll(/(?:href|src)="([^"]+)"/g)) add(m[1]);
      for (const m of body.matchAll(/\\"((?:\/[^"\\]*)?\/_next\/static\/[^"\\]+)\\"/g)) add(m[1]);
    } else if (url.endsWith(".css")) {
      for (const m of body.matchAll(/url\(["']?([^"')]+)["']?\)/g)) if (!m[1].startsWith("data:")) add(m[1]);
    }
  }
  return seen;
};

const sites = {};
let tmp;

before(async () => {
  if (skip) return;
  mkdirSync(path.join(root, ".next"), { recursive: true });
  tmp = mkdtempSync(path.join(root, ".next", "base-path-"));
  const [plain, prefixed] = await Promise.all([
    exportSite(path.join(tmp, "plain"), {}),
    // No leading slash, trailing slash: also proves the fix reaches the build.
    exportSite(path.join(tmp, "prefixed"), { BASE_PATH: "ordexa-lite/" }),
  ]);
  sites.plain = { out: plain, ...(await serve(plain, "")) };
  sites.prefixed = { out: prefixed, ...(await serve(prefixed, BASE)) };
});

after(() => {
  for (const s of Object.values(sites)) {
    s.server.closeAllConnections();
    s.server.close();
  }
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

const assertComplete = (seen) => {
  assert.deepEqual([...seen].filter(([, status]) => status !== 200), []);
  const urls = [...seen.keys()];
  for (const ext of [".css", ".js", ".woff2", ".ico"]) assert.ok(urls.some((u) => u.endsWith(ext)), `no ${ext} found by the crawl`);
};

test("export with BASE_PATH: pages, stylesheets, scripts, fonts and icon all load under the path", { skip }, async () => {
  const seen = await crawl(sites.prefixed.origin, [`${BASE}/`, `${BASE}/login/`]);
  assertComplete(seen);
  for (const u of seen.keys()) assert.ok(u.startsWith(`${BASE}/`), `${u} is outside ${BASE}/`);
});

test("export with BASE_PATH: an unknown page gets the 404 page, styled, with a way back", { skip }, async () => {
  const res = await fetch(`${sites.prefixed.origin}${BASE}/nope/deeper`);
  const html = await res.text();
  assert.equal(res.status, 404);
  assert.match(html, new RegExp(`href="${BASE}/"`));
  const css = html.match(/href="([^"]+\.css)"/)?.[1];
  assert.ok(css?.startsWith(`${BASE}/_next/`), css);
  assert.equal((await fetch(sites.prefixed.origin + css)).status, 200);
});

test("export with BASE_PATH: sitemap.xml and robots.txt carry the path", { skip }, async () => {
  const { siteConfig } = await import("@/config/site.ts");
  const read = (f) => readFileSync(path.join(sites.prefixed.out, f), "utf8");
  const host = new URL(siteConfig.url).origin;
  const locs = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, [`${host}${BASE}/`, `${host}${BASE}/login/`]);
  assert.ok(read("robots.txt").includes(`Sitemap: ${host}${BASE}/sitemap.xml`));
});

test("export without BASE_PATH: everything loads from the root and no path is added", { skip }, async () => {
  assertComplete(await crawl(sites.plain.origin, ["/", "/login/"]));
  for (const f of walk(sites.plain.out)) {
    if (!/\.(html|txt|xml|css|js)$/.test(f)) continue;
    assert.ok(!readFileSync(path.join(sites.plain.out, f), "utf8").includes(`${BASE}/_next`), f);
  }
});

test("export without BASE_PATH: the Next.js config has no basePath key", async () => {
  const saved = { STATIC_EXPORT: process.env.STATIC_EXPORT, BASE_PATH: process.env.BASE_PATH };
  try {
    process.env.STATIC_EXPORT = "1";
    delete process.env.BASE_PATH;
    const { default: config } = await import("../next.config.ts");
    assert.deepEqual(config, { output: "export", trailingSlash: true, images: { unoptimized: true } });
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
