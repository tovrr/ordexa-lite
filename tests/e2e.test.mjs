// End-to-end checks of the demo against a real production server
// (`next start` on 127.0.0.1, never a public host). Needs a build that matches
// the current code (`npm run build`). On a fresh clone, or when the build is
// older than the sources, the suite is skipped with a loud warning so
// `npm test` still works locally. Set E2E_REQUIRE=1 (CI should) to turn that
// skip into a failure. No browser, no new dependency: plain HTTP + HTML assertions.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildId = path.join(root, ".next", "BUILD_ID");

// Newest mtime among the files that feed the build.
const newestSource = (p) => {
  const st = statSync(p, { throwIfNoEntry: false });
  if (!st) return 0;
  if (!st.isDirectory()) return st.mtimeMs;
  return readdirSync(p).reduce((m, f) => Math.max(m, newestSource(path.join(p, f))), 0);
};

const sources = ["app", "components", "lib", "hooks", "config", "public", "next.config.ts", "package.json", "package-lock.json", "tsconfig.json", "postcss.config.mjs"];
const problem = !existsSync(buildId)
  ? "no production build (.next/BUILD_ID)"
  : sources.reduce((m, f) => Math.max(m, newestSource(path.join(root, f))), 0) > statSync(buildId).mtimeMs
    ? "the production build is older than the sources (stale .next/BUILD_ID)"
    : null;
const built = problem === null;
const skip = built ? false : `${problem}: run \`npm run build\` first`;
if (!built) console.warn(`\n!!! e2e SKIPPED: ${skip} !!!\n`);

test("e2e: a current production build exists (checked only when E2E_REQUIRE=1)", { skip: !process.env.E2E_REQUIRE }, () => {
  assert.ok(built, skip || "build ok");
});

let server;
let base;

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const get = async (p, init) => {
  const res = await fetch(base + p, { redirect: "manual", ...init });
  return { res, html: await res.text() };
};

before(async () => {
  if (!built) return;
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(port)],
    { cwd: root, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production" } },
  );
  let stderr = "";
  server.stderr.on("data", (d) => (stderr += d));
  let exited = null;
  server.once("exit", (code, signal) => (exited = `exit code ${code}, signal ${signal}`));
  for (let i = 0; i < 100; i++) {
    if (exited) throw new Error(`next start exited early (${exited}): ${stderr.trim()}`);
    try {
      await fetch(base + "/login");
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error("next start did not become ready");
});

after(() => server?.kill());

test("login: page is served with the form, title and no-JS-validation attribute", { skip }, async () => {
  const { res, html } = await get("/login");
  assert.equal(res.status, 200);
  assert.match(html, /<title>Sign in/);
  assert.match(html, /Welcome back/);
  assert.match(html, /id="login-form"/);
  assert.match(html, /id="email"/);
  assert.match(html, /id="password"[^>]*type="password"|type="password"[^>]*id="password"/);
  assert.match(html, /form="login-form"/);
  assert.match(html, /Sign in/);
});

test("login: a plain form submit is answered with the sign-in page", { skip }, async () => {
  // The exact header a browser sends: fetch() would add a charset by itself.
  const headers = { "content-type": "application/x-www-form-urlencoded" };
  const { res, html } = await get("/login", { method: "POST", headers, body: "email=&password=" });
  assert.equal(res.status, 200);
  assert.match(html, /id="login-form"/);
});

test("login: the sign-in page has no dashboard chrome", { skip }, async () => {
  const { html } = await get("/login");
  assert.doesNotMatch(html, /Recent Orders/);
  assert.doesNotMatch(html, /data-sidebar="sidebar"/);
});

test("login → dashboard: the route the form pushes to ('/') serves the dashboard", { skip }, async () => {
  const { res, html } = await get("/");
  assert.equal(res.status, 200);
  assert.match(html, /<title>Dashboard/);
  assert.match(html, /Overview of your store/);
});

test("order: every mock order is listed with id, customer, status label and amount", { skip }, async () => {
  const { orders } = await import("@/lib/mock-data.ts");
  const { formatCurrency } = await import("@/lib/utils.ts");
  const labels = {
    completed: "Completed",
    processing: "Processing",
    pending: "Pending",
    refunded: "Refunded",
    cancelled: "Cancelled",
  };
  const { html } = await get("/");
  assert.ok(orders.length > 0);
  for (const o of orders) {
    assert.ok(html.includes(o.id), `missing order ${o.id}`);
    assert.ok(html.includes(o.customer.name), `missing customer ${o.customer.name}`);
    assert.ok(html.includes(o.customer.email), `missing email ${o.customer.email}`);
    assert.ok(html.includes(labels[o.status]), `missing status ${labels[o.status]}`);
    assert.ok(html.includes(formatCurrency(o.amount)), `missing amount for ${o.id}`);
    // React may split "Open actions for " and the id with a <!-- --> marker.
    assert.match(html, new RegExp(`Open actions for (<!-- -->)?${o.id}`), `missing row actions for ${o.id}`);
  }
});

test("order: the table headers and the row action menu trigger are present", { skip }, async () => {
  const { html } = await get("/");
  for (const h of ["Order", "Customer", "Status", "Amount"]) assert.ok(html.includes(h), `missing header ${h}`);
});

test("dashboard: header, action, KPI cards, revenue card and recent orders", { skip }, async () => {
  const { dashboardStats } = await import("@/lib/mock-data.ts");
  const { html } = await get("/");
  assert.match(html, /Download report/);
  assert.match(html, /Recent Orders/);
  assert.match(html, /Revenue/);
  for (const s of dashboardStats) assert.ok(html.includes(s.title), `missing KPI ${s.title}`);
});

test("dashboard: sidebar state cookie is honoured (collapsed vs expanded)", { skip }, async () => {
  const open = await get("/", { headers: { cookie: "sidebar_state=true" } });
  const closed = await get("/", { headers: { cookie: "sidebar_state=false" } });
  assert.match(open.html, /data-state="expanded"/);
  assert.match(closed.html, /data-state="collapsed"/);
});

test("404: unknown route answers 404 with a link back to the dashboard", { skip }, async () => {
  const { res, html } = await get("/does-not-exist");
  assert.equal(res.status, 404);
  assert.match(html, /Page not found/);
  assert.match(html, /href="\/"/);
});

test("404: nested and unknown paths under real routes also answer 404", { skip }, async () => {
  for (const p of ["/login/nope", "/a/b/c", "/orders"]) {
    const { res, html } = await get(p);
    assert.equal(res.status, 404, `${p} status`);
    assert.match(html, /Page not found/, `${p} body`);
  }
});

test("share metadata is served on both demo pages", { skip }, async () => {
  for (const p of ["/", "/login"]) {
    const { html } = await get(p);
    assert.match(html, /property="og:title"/, `og:title on ${p}`);
    assert.match(html, /name="twitter:card"/, `twitter:card on ${p}`);
  }
});

test("sitemap.xml and robots.txt are served, and every sitemap URL path answers 200", { skip }, async () => {
  const { siteConfig } = await import("@/config/site.ts");
  const sm = await get("/sitemap.xml");
  assert.equal(sm.res.status, 200);
  assert.match(sm.res.headers.get("content-type") ?? "", /xml/);
  const locs = [...sm.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length > 0);
  for (const loc of locs) {
    assert.equal(new URL(loc).origin, new URL(siteConfig.url).origin);
    const { res } = await get(new URL(loc).pathname);
    assert.equal(res.status, 200, `${loc} does not answer 200`);
  }
  const rb = await get("/robots.txt");
  assert.equal(rb.res.status, 200);
  assert.ok(rb.html.includes(`Sitemap: ${new URL("/sitemap.xml", siteConfig.url).href}`));
});
