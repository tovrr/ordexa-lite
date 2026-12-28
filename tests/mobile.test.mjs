// Mobile checks in a real browser (headless Chromium over the DevTools protocol)
// against a production server on 127.0.0.1 — never a public host. Viewport
// 375x812, touch emulation. No new dependency: Node's built-in WebSocket/fetch
// drive the browser. Skipped (loudly) when there is no current build or no
// Chromium; set E2E_REQUIRE=1 (CI should) to turn that skip into a failure.
// Override the browser with CHROMIUM_PATH. Also checks that "Download report"
// saves its CSV.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir, homedir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildId = path.join(root, ".next", "BUILD_ID");
const WIDTH = 375;
const HEIGHT = 812;
const MIN_TARGET = 44;
const ZOOM_LOCK = /user-scalable=(no|0)|maximum-scale=1(\.0)?(,|$)/;

const newestSource = (p) => {
  const st = statSync(p, { throwIfNoEntry: false });
  if (!st) return 0;
  if (!st.isDirectory()) return st.mtimeMs;
  return readdirSync(p).reduce((m, f) => Math.max(m, newestSource(path.join(p, f))), 0);
};

function findChromium() {
  const candidates = [process.env.CHROMIUM_PATH];
  const pw = path.join(process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(homedir(), ".cache", "ms-playwright"));
  if (existsSync(pw)) {
    for (const d of readdirSync(pw).filter((n) => /^chromium-\d+$/.test(n))) {
      candidates.push(path.join(pw, d, "chrome-linux64", "chrome"), path.join(pw, d, "chrome-linux", "chrome"));
    }
  }
  candidates.push("/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome");
  return candidates.find((c) => c && existsSync(c)) ?? null;
}

const sources = ["app", "components", "lib", "hooks", "config", "public", "next.config.ts", "package.json", "package-lock.json", "tsconfig.json", "postcss.config.mjs"];
const chromium = findChromium();
const problem = !existsSync(buildId)
  ? "no production build (.next/BUILD_ID)"
  : sources.reduce((m, f) => Math.max(m, newestSource(path.join(root, f))), 0) > statSync(buildId).mtimeMs
    ? "the production build is older than the sources (stale .next/BUILD_ID)"
    : !chromium
      ? "no Chromium found (set CHROMIUM_PATH)"
      : typeof WebSocket === "undefined"
        ? "no global WebSocket (Node 22+ needed)"
        : null;
const skip = problem === null ? false : `${problem}: run \`npm run build\` first / install Chromium`;
if (problem) console.warn(`\n!!! mobile SKIPPED: ${skip} !!!\n`);

test("mobile: a build and a browser exist (checked only when E2E_REQUIRE=1)", { skip: !process.env.E2E_REQUIRE }, () => {
  assert.equal(problem, null, skip || "ok");
});

// Needs no browser: keeps the pinch-zoom check itself honest.
test("mobile: the zoom-lock pattern catches locked viewports only", () => {
  for (const locked of ["user-scalable=no", "user-scalable=0", "maximum-scale=1", "maximum-scale=1.0", "maximum-scale=1.0, width=device-width"]) {
    assert.match(locked, ZOOM_LOCK);
  }
  for (const free of ["width=device-width, initial-scale=1", "maximum-scale=1.5", "maximum-scale=10", "user-scalable=yes"]) {
    assert.doesNotMatch(free, ZOOM_LOCK);
  }
});

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

let server, browser, profile, base, ws;
let nextId = 1;
const pending = new Map();
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`DevTools ${method} timed out`));
    }, 30_000);
    pending.set(id, {
      resolve: (v) => (clearTimeout(timer), resolve(v)),
      reject: (e) => (clearTimeout(timer), reject(e)),
    });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

async function startServer() {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(port)],
    { cwd: root, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production" } },
  );
  server.stderr.resume(); // drain, so a chatty server cannot stall on a full pipe
  let exited = null;
  server.once("exit", (code) => (exited = code));
  for (let i = 0; i < 100; i++) {
    if (exited !== null) throw new Error(`next start exited early (code ${exited})`);
    try {
      await fetch(base + "/login");
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error("next start did not become ready");
}

async function startBrowser() {
  const port = await freePort();
  profile = mkdtempSync(path.join(tmpdir(), "ordexa-mobile-"));
  browser = spawn(
    chromium,
    ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let log = ""; // tail of stderr, for the failure message
  browser.stderr.on("data", (d) => (log = (log + d).slice(-2000)));
  let exited = null;
  browser.once("exit", (code, signal) => (exited = signal ?? code));
  browser.once("error", (e) => (exited = e.message));
  let version;
  // A cold start on a CI runner can take more than 20s: allow 60s.
  for (let i = 0; i < 300 && !version && exited === null; i++) {
    try {
      version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  if (!version) throw new Error(`Chromium did not expose the DevTools endpoint (${chromium}, exit: ${exited ?? "still running"})\n${log}`);
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("DevTools websocket failed"));
  });
  ws.onclose = () => {
    for (const p of pending.values()) p.reject(new Error("DevTools websocket closed"));
    pending.clear();
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    const p = msg.id && pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message));
    else p.resolve(msg.result);
  };
}

before(async () => {
  if (skip) return;
  await startServer();
  await startBrowser();
});

after(() => {
  try { ws?.close(); } catch {}
  browser?.kill();
  server?.kill();
  if (profile) setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500).unref();
});

// Opens `route` in a fresh 375x812 touch-emulated tab, runs `fn` with an
// `evaluate(expression)` helper and the raw DevTools `cmd`, then closes the tab.
// `scripts: false` loads the page without running its JavaScript.
async function withPage(route, fn, width = WIDTH, { scripts = true } = {}) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const cmd = (m, p) => send(m, p, sessionId);
  try {
    await cmd("Page.enable");
    await cmd("Emulation.setDeviceMetricsOverride", { width, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
    await cmd("Emulation.setTouchEmulationEnabled", { enabled: true });
    if (!scripts) await cmd("Emulation.setScriptExecutionDisabled", { value: true });
    await cmd("Page.navigate", { url: base + route });
    for (let i = 0; i < 100; i++) {
      const r = await cmd("Runtime.evaluate", { expression: "document.readyState === 'complete' && !!document.querySelector('h1, [data-slot=card-title]')", returnByValue: true });
      if (r.result.value) break;
      await new Promise((r2) => setTimeout(r2, 100));
    }
    await new Promise((r) => setTimeout(r, 500)); // hydration + chart
    const evaluate = async (expression) => {
      const r = await cmd("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description ?? ""));
      return r.result.value;
    };
    return await fn(evaluate, cmd);
  } finally {
    await send("Target.closeTarget", { targetId }).catch(() => {});
  }
}

// Runs in the page. Lists the visible interactive elements under `scope`
// with their box, and the elements sticking out of the viewport.
const MEASURE = (scope) => `(() => {
  const scope = document.querySelector(${JSON.stringify(scope)});
  if (!scope) throw new Error('MEASURE: scope not found: ' + ${JSON.stringify(scope)});
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=combobox], [role=tab], [role=link], summary';
  const label = (e) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || e.id || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const targets = [...scope.querySelectorAll(sel)].filter(visible).map((e) => {
    const r = e.getBoundingClientRect();
    return { tag: e.tagName.toLowerCase(), label: label(e), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
  });
  const de = document.documentElement;
  const out = [...document.body.querySelectorAll('*')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || (r.right <= ${WIDTH} + 0.5 && r.left >= -0.5)) return false;
    // Fine when a clipping/scrolling ancestor contains it (tables, carousels).
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(o.overflowX) && p.getBoundingClientRect().right <= ${WIDTH} + 0.5) return false;
    }
    if (e.closest('.sr-only')) return false; // visually hidden text
    return getComputedStyle(e).position !== 'fixed';
  }).map((e) => e.tagName.toLowerCase() + '[' + (e.getAttribute('data-slot') || '') + '].' + String(e.className).split(' ')[0] + ' left=' + Math.round(e.getBoundingClientRect().left) + ' right=' + Math.round(e.getBoundingClientRect().right));
  return { scrollWidth: de.scrollWidth, bodyScrollWidth: document.body.scrollWidth, clientWidth: de.clientWidth, targets, out };
})()`;

const tooSmall = (targets) =>
  targets.filter((t) => t.w < MIN_TARGET - 0.5 || t.h < MIN_TARGET - 0.5).map((t) => `${t.tag} "${t.label}" ${t.w}x${t.h}`);

for (const route of ["/", "/login"]) {
  test(`mobile ${WIDTH}px ${route}: no horizontal overflow`, { skip }, async () => {
    await withPage(route, async (ev) => {
      const m = await ev(MEASURE("body"));
      assert.ok(m.scrollWidth <= WIDTH && m.bodyScrollWidth <= WIDTH, `page is ${m.scrollWidth}px wide (viewport ${m.clientWidth}px)`);
      assert.deepEqual(m.out, [], "elements stick out of the viewport");
    });
  });

  test(`mobile ${WIDTH}px ${route}: every tap target is at least ${MIN_TARGET}x${MIN_TARGET}px`, { skip }, async () => {
    await withPage(route, async (ev) => {
      const m = await ev(MEASURE("body"));
      assert.ok(m.targets.length > 0, "no interactive element found");
      assert.deepEqual(tooSmall(m.targets), []);
    });
  });

  test(`mobile ${WIDTH}px ${route}: viewport meta allows pinch-zoom`, { skip }, async () => {
    await withPage(route, async (ev) => {
      const content = await ev(`document.querySelector('meta[name=viewport]')?.content ?? ''`);
      assert.match(content, /width=device-width/);
      assert.doesNotMatch(content, ZOOM_LOCK);
    });
  });
}

// Menus, the palette and the drawer only exist once opened, and animate in.
// Measuring mid-animation gives wrong boxes, and on a busy machine the animation
// can start late, so wait for the end state itself, not for a fixed delay:
// on screen, no animation or transition left, and the same box twice in a row.
const SETTLE_TIMEOUT = 10_000;

async function settle(ev, scope) {
  const probe = `(() => {
    const e = document.querySelector(${JSON.stringify(scope)});
    if (!e) return null;
    const { left, top, right, bottom, width, height } = e.getBoundingClientRect();
    return {
      box: [left, top, width, height].join(),
      onScreen: right > 0 && bottom > 0,
      animating: e.getAnimations().some((a) => a.playState !== 'finished'),
    };
  })()`;
  const deadline = Date.now() + SETTLE_TIMEOUT;
  let previous, state;
  do {
    previous = state;
    state = await ev(probe);
    if (state?.onScreen && !state.animating && state.box === previous?.box) return;
    await new Promise((r) => setTimeout(r, 100));
  } while (Date.now() < deadline);
  assert.fail(`${scope} did not settle within ${SETTLE_TIMEOUT}ms, last state (box is left,top,width,height): ${JSON.stringify(state)}`);
}

async function waitFor(ev, expression, what) {
  for (let i = 0; i < 50; i++) {
    if (await ev(expression)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`${what} did not appear`);
}

// Button whose text (screen-reader text included) contains `text`.
const button = (text) =>
  `[...document.querySelectorAll('button')].find((b) => b.textContent.includes(${JSON.stringify(text)}))`;

async function assertOpenedTargets(ev, scope, minTargets) {
  await waitFor(ev, `!!document.querySelector('${scope}')`, scope);
  await settle(ev, scope);
  const m = await ev(MEASURE(scope));
  assert.ok(m.targets.length >= minTargets, `only ${m.targets.length} targets in ${scope}`);
  assert.deepEqual(tooSmall(m.targets), []);
}

// Radix menus open on pointerdown, not on click().
const pressMenu = (ev, trigger) =>
  ev(`${trigger}.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }))`);

for (const [name, trigger, minTargets] of [
  ["theme", button("Toggle theme"), 3],
  ["user", button("Open user menu"), 1],
  ["order row", button("Open actions for"), 1],
  ["notifications", button("Notifications ("), 1],
]) {
  test(`mobile ${WIDTH}px /: the ${name} menu has ${MIN_TARGET}px tap targets`, { skip }, async () => {
    await withPage("/", async (ev) => {
      await pressMenu(ev, trigger);
      await assertOpenedTargets(ev, "[data-slot=dropdown-menu-content]", minTargets);
    });
  });
}

test(`mobile ${WIDTH}px /: the command palette has ${MIN_TARGET}px tap targets`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await ev(`${button("Search...")}.click()`);
    await waitFor(ev, `!!document.querySelector('[cmdk-item]')`, "the command palette");
    await assertOpenedTargets(ev, "[data-slot=dialog-content]", 3);
  });
});

// Entries without a page are not offered: these lists are all a visitor gets.
const texts = (selector) => `[...document.querySelectorAll('${selector}')].map((e) => e.textContent.trim())`;

test(`mobile ${WIDTH}px /: the command palette lists only entries with a page`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await ev(`${button("Search...")}.click()`);
    await waitFor(ev, `!!document.querySelector('[cmdk-item]')`, "the command palette");
    assert.deepEqual(await ev(texts("[cmdk-item]")), ["Dashboard"]);
  });
});

test(`mobile ${WIDTH}px /: the header user menu offers only "Log out"`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await pressMenu(ev, button("Open user menu"));
    await waitFor(ev, `!!document.querySelector('[role=menuitem]')`, "the user menu");
    assert.deepEqual(await ev(texts("[role=menuitem]")), ["Log out"]);
    assert.equal(await ev(`document.querySelector('[role=menuitem]').getAttribute('href')`), "/login");
  });
});

// Every "Pro" entry is external, so the palette leaves them all out: their
// heading must go with them. Also after a search, and when nothing matches.
test(`mobile ${WIDTH}px /: the command palette has no empty group`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await ev(`${button("Search...")}.click()`);
    await waitFor(ev, `!!document.querySelector('[cmdk-item]')`, "the command palette");
    // cmdk keeps a filtered-out group in the page, hidden.
    const headings = texts("[cmdk-group]:not([hidden]) [cmdk-group-heading]");
    const type = (value) =>
      ev(`(() => {
        const input = document.querySelector('[cmdk-input]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
    assert.deepEqual(await ev(headings), ["Overview"]);

    await type("zzz");
    await waitFor(ev, `!!document.querySelector('[cmdk-empty]')`, "the empty result");
    assert.deepEqual(await ev(headings), []);
    assert.deepEqual(await ev(texts("[cmdk-item]")), []);

    await type("dash");
    await waitFor(ev, `!!document.querySelector('[cmdk-item]')`, "the matching entry");
    assert.deepEqual(await ev(headings), ["Overview"]);
    assert.deepEqual(await ev(texts("[cmdk-item]")), ["Dashboard"]);
  });
});

// "Copy order ID" is the only row action the free version can carry out. The
// clipboard is replaced in the page: headless Chromium has no real one to read.
test(`mobile ${WIDTH}px /: every order row action does something`, { skip }, async () => {
  const { orders } = await import("@/lib/mock-data.ts");
  await withPage("/", async (ev) => {
    await ev(`(() => {
      window.copied = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copied.push(t); } } });
    })()`);
    // The second row, so that "always the first order" would be caught.
    await pressMenu(ev, button(`Open actions for ${orders[1].id}`));
    await waitFor(ev, `!!document.querySelector('[role=menuitem]')`, "the row menu");
    assert.deepEqual(await ev(texts("[role=menuitem]")), ["Copy order ID"]);
    await ev(`document.querySelector('[role=menuitem]').click()`);
    await waitFor(ev, `!document.querySelector('[role=menuitem]')`, "the closed menu");
    assert.deepEqual(await ev(`window.copied`), [orders[1].id]);
  });
});

// What a visitor sees and what a screen reader is told must match the real row
// order, after zero to three clicks (the third restores the initial order), and
// the header must stay in place.
test(`mobile ${WIDTH}px /: the "Amount" header shows the sort state`, { skip }, async () => {
  const { orders } = await import("@/lib/mock-data.ts");
  const ids = (list) => list.map((o) => o.id);
  const ascending = orders.toSorted((a, b) => a.amount - b.amount);
  const descending = orders.toSorted((a, b) => b.amount - a.amount);
  await withPage("/", async (ev) => {
    const read = () => ev(`(() => {
      const th = [...document.querySelectorAll('th')].find((e) => e.textContent.trim() === 'Amount');
      const b = th.querySelector('button');
      const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.width, r.height].map((n) => Math.round(n * 10) / 10); };
      return {
        name: b.textContent.trim(),
        icon: ['arrow-up-down', 'arrow-up', 'arrow-down'].find((n) => b.querySelector('svg').classList.contains('lucide-' + n)),
        sort: th.getAttribute('aria-sort'),
        others: [...document.querySelectorAll('th')].filter((e) => e !== th && e.hasAttribute('aria-sort')).length,
        rows: [...document.querySelectorAll('tbody tr')].map((r) => r.cells[0].textContent.trim()),
        boxes: { th: box(th), button: box(b), icon: box(b.querySelector('svg')) },
      };
    })()`);
    const click = async (expected) => {
      await ev(`${button("Amount")}.click()`);
      await waitFor(ev, `!!document.querySelector('th[aria-sort=${expected}]')`, `aria-sort=${expected}`);
    };

    const initial = await read();
    const { boxes } = initial;
    assert.ok(boxes.button[2] >= MIN_TARGET, `the button is ${boxes.button[2]}px tall`);
    const state = (icon, sort, list) => ({ name: "Amount", icon, sort, others: 0, rows: ids(list), boxes });
    assert.deepEqual(initial, state("arrow-up-down", "none", orders));
    await click("ascending");
    assert.deepEqual(await read(), state("arrow-up", "ascending", ascending));
    await click("descending");
    assert.deepEqual(await read(), state("arrow-down", "descending", descending));
    await click("none");
    assert.deepEqual(await read(), initial);
  });
});

async function openDrawer(ev) {
  // The server renders the desktop sidebar; on a phone it goes away once the app
  // knows the width. A tap before that toggles the hidden desktop sidebar and no
  // drawer opens, so wait for the mobile layout first.
  await waitFor(
    ev,
    `!!document.querySelector('[data-sidebar=trigger]') && !document.querySelector('[data-slot=sidebar][data-state]:not([data-mobile])')`,
    "the mobile layout",
  );
  await ev(`document.querySelector('[data-sidebar=trigger]').click()`);
  await waitFor(ev, `!!document.querySelector('[data-mobile=true] [data-sidebar=menu-button]')`, "the drawer");
  await settle(ev, "[data-mobile=true]");
}

test(`mobile ${WIDTH}px /: the sidebar drawer opens, fits and has ${MIN_TARGET}px tap targets`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await openDrawer(ev);
    const m = await ev(MEASURE("[data-mobile=true]"));
    assert.ok(m.targets.length > 3, `only ${m.targets.length} targets in the drawer`);
    assert.deepEqual(tooSmall(m.targets), []);
    assert.deepEqual(m.out, []);
  });
});

const DRAWER_CLOSED = `!document.querySelector('[data-mobile=true]')`;

test(`mobile ${WIDTH}px /: the sidebar drawer has a close button of its own`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await openDrawer(ev);
    const boxes = await ev(`[...document.querySelectorAll('[data-mobile=true] :is(a, button)')].map((e) => {
      const { left, top, right, bottom } = e.getBoundingClientRect();
      return { label: e.textContent.trim(), left, top, right, bottom };
    })`);
    const close = boxes.find((b) => b.label === "Close");
    assert.ok(close && close.right - close.left >= MIN_TARGET && close.bottom - close.top >= MIN_TARGET, `close button: ${JSON.stringify(close)}`);
    const under = boxes.filter((b) => b !== close && b.right > b.left && b.left < close.right && b.right > close.left && b.top < close.bottom && b.bottom > close.top);
    assert.deepEqual(under.map((b) => b.label), [], "targets under the close button");
    await ev(`[...document.querySelectorAll('[data-mobile=true] button')].find((b) => b.textContent.trim() === 'Close').click()`);
    await waitFor(ev, DRAWER_CLOSED, "the closed drawer");
  });
});

test(`mobile ${WIDTH}px /: following a link closes the sidebar drawer`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await openDrawer(ev);
    // Something that is not a link leaves it open.
    await ev(`document.querySelector('[data-mobile=true] [data-sidebar=group-label]').click()`);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(await ev(`document.querySelector('[data-mobile=true]')?.dataset.state`), "open");
    await ev(`[...document.querySelectorAll('[data-mobile=true] a')].find((a) => a.textContent.trim() === 'Dashboard').click()`);
    await waitFor(ev, DRAWER_CLOSED, "the closed drawer");
  });
});

test(`mobile ${WIDTH}px /: the sidebar links are a <nav> with the current page marked`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await openDrawer(ev);
    const nav = await ev(`(() => {
      const navs = [...document.querySelectorAll('[data-mobile=true] nav')];
      return {
        navs: navs.length,
        links: navs.flatMap((n) => [...n.querySelectorAll('a')]).length,
        current: [...document.querySelectorAll('[aria-current]')].map((e) => [e.textContent.trim(), e.getAttribute('aria-current')]),
      };
    })()`);
    assert.equal(nav.navs, 1);
    assert.ok(nav.links > 1, `${nav.links} links in the <nav>`);
    assert.deepEqual(nav.current, [["Dashboard", "page"]]);
  });
});

test(`mobile ${WIDTH}px /: the palette's title and description are inside its dialog`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await ev(`${button("Search...")}.click()`);
    await waitFor(ev, `!!document.querySelector('[cmdk-item]')`, "the command palette");
    const found = await ev(`(() => {
      const dialog = document.querySelector('[role=dialog]');
      const text = (attribute) => {
        const e = document.getElementById(dialog.getAttribute(attribute));
        return { text: e?.textContent, inside: dialog.contains(e) };
      };
      return { title: text('aria-labelledby'), description: text('aria-describedby') };
    })()`);
    assert.deepEqual(found, {
      title: { text: "Command Palette", inside: true },
      description: { text: "Search for a command to run...", inside: true },
    });
  });
});

test(`mobile ${WIDTH}px /: selecting a notification marks it as read`, { skip }, async () => {
  const { notifications } = await import("@/lib/mock-data.ts");
  const unread = notifications.flatMap((n, i) => (n.unread ? [i] : []));
  assert.ok(unread.length > 1, "the demo data needs several unread notifications");
  await withPage("/", async (ev) => {
    const bell = button("Notifications (");
    const label = (count) => `${bell}?.textContent.trim() === 'Notifications (${count} unread)'`;
    const dots = `[...document.querySelectorAll('[role=menuitem]')].flatMap((e, i) => (e.querySelector('.bg-primary') ? [i] : []))`;
    await waitFor(ev, label(unread.length), "the unread count");
    for (let left = unread.length; left > 0; left--) {
      await pressMenu(ev, bell);
      await waitFor(ev, `!!document.querySelector('[role=menuitem]')`, "the notifications");
      assert.deepEqual(await ev(dots), unread.slice(-left));
      await ev(`document.querySelectorAll('[role=menuitem]')[${unread.at(-left)}].click()`);
      await waitFor(ev, `!document.querySelector('[role=menuitem]')`, "the closed menu");
      await waitFor(ev, label(left - 1), `the count of ${left - 1}`);
    }
    assert.equal(await ev(`!!${bell}.querySelector('span[aria-hidden]')`), false, "the dot is still on the bell");
  });
});

// No clipboard outside https/localhost, and a browser may refuse the write.
for (const [name, clipboard] of [
  ["missing", "undefined"],
  ["refusing", "{ writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) }"],
]) {
  test(`mobile ${WIDTH}px /: "Copy order ID" raises no error with a ${name} clipboard`, { skip }, async () => {
    await withPage("/", async (ev) => {
      await ev(`(() => {
        window.failures = [];
        addEventListener('error', (e) => window.failures.push(e.message));
        addEventListener('unhandledrejection', (e) => window.failures.push(String(e.reason)));
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: ${clipboard} });
      })()`);
      await pressMenu(ev, button("Open actions for"));
      await waitFor(ev, `!!document.querySelector('[role=menuitem]')`, "the row menu");
      // Not offered when it cannot work at all.
      assert.equal(await ev(`document.querySelector('[role=menuitem]').getAttribute('aria-disabled') === 'true'`), name === "missing");
      await ev(`document.querySelector('[role=menuitem]').click()`);
      await new Promise((r) => setTimeout(r, 500));
      assert.deepEqual(await ev(`window.failures`), []);
    });
  });
}

// With Caps Lock on, the browser reports "K" and "B".
test(`mobile ${WIDTH}px /: Ctrl/Cmd+K and Ctrl/Cmd+B work with Caps Lock on`, { skip }, async () => {
  const press = (key, modifiers) =>
    `document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true, cancelable: true, ...${JSON.stringify(modifiers)} }))`;
  for (const [key, opened] of [["K", "[cmdk-item]"], ["B", "[data-mobile=true]"]]) {
    for (const modifier of ["ctrlKey", "metaKey"]) {
      await withPage("/", async (ev) => {
        // Ctrl+Shift+K and Ctrl+Shift+B belong to the browser.
        await ev(press(key, { [modifier]: true, shiftKey: true }));
        await new Promise((r) => setTimeout(r, 500));
        assert.equal(await ev(`!!document.querySelector('${opened}')`), false, `${modifier}+Shift+${key}`);
        await ev(press(key, { [modifier]: true }));
        await waitFor(ev, `!!document.querySelector('${opened}')`, `${modifier}+${key}: ${opened}`);
      });
    }
  }
});

test(`mobile ${WIDTH}px /: the "Revenue" header text is not squeezed by the range tabs`, { skip }, async () => {
  await withPage("/", async (ev) => {
    const lines = await ev(`(() => {
      const e = [...document.querySelectorAll('[data-slot=card-description]')].find((d) => d.textContent.includes('total for the'));
      return Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
    })()`);
    assert.equal(lines, 1, "lines of text under the title");
  });
});

test(`mobile ${WIDTH}px /: the selected range tab controls the chart's panel`, { skip }, async () => {
  await withPage("/", async (ev) => {
    for (const label of ["30 days", "7 days", "90 days"]) {
      const tab = `[...document.querySelectorAll('[role=tab]')].find((t) => t.textContent === '${label}')`;
      await waitFor(
        ev,
        `(${tab}.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })), ${tab}.getAttribute('aria-selected') === 'true')`,
        `the ${label} tab`,
      );
      const panel = await ev(`(() => {
        const tab = ${tab};
        const panel = document.getElementById(tab.getAttribute('aria-controls'));
        return panel && { role: panel.getAttribute('role'), labelled: panel.getAttribute('aria-labelledby') === tab.id, chart: !!panel.querySelector('[data-slot=chart], [data-slot=skeleton]') };
      })()`);
      assert.deepEqual(panel, { role: "tabpanel", labelled: true, chart: true }, label);
    }
  });
});

// A closed drawer must be an error, not a measurement of the whole page.
test(`mobile ${WIDTH}px /: measuring the closed drawer fails`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await assert.rejects(ev(MEASURE("[data-mobile=true]")), /MEASURE: scope not found/);
  });
});

// The demo data resolves at once, so the loading state never shows: put the
// server-rendered skeleton into the live page, with its real CSS, and measure it.
test(`mobile ${WIDTH}px /: the header button skeleton is as tall as the button, ${MIN_TARGET}px`, { skip }, async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { PageHeaderSkeleton } = await import("@/components/shared/skeletons");
  const html = renderToStaticMarkup(createElement(PageHeaderSkeleton));
  await withPage("/", async (ev) => {
    const heights = await ev(`(() => {
      const button = ${button("Download report")}.getBoundingClientRect().height;
      const host = document.querySelector('main').appendChild(document.createElement('div'));
      host.innerHTML = ${JSON.stringify(html)};
      // The action placeholder is the header's last block.
      return { button, skeleton: host.firstElementChild.lastElementChild.getBoundingClientRect().height };
    })()`);
    assert.deepEqual(heights, { button: MIN_TARGET, skeleton: MIN_TARGET });
  });
});

test(`mobile ${WIDTH}px /: the drawer user menu has ${MIN_TARGET}px tap targets`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await openDrawer(ev);
    await pressMenu(ev, `document.querySelector('[data-mobile=true] [data-sidebar=footer] button')`);
    await assertOpenedTargets(ev, "[data-slot=dropdown-menu-content]", 1);
    assert.deepEqual(await ev(texts("[role=menuitem]")), ["Log out"]);
  });
});

test(`mobile ${WIDTH}px /: drawer badges are centred on their button`, { skip }, async () => {
  await withPage("/", async (ev) => {
    await openDrawer(ev);
    const offsets = await ev(`[...document.querySelectorAll('[data-mobile=true] [data-sidebar=menu-badge]')].map((b) => {
      const mid = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
      return mid(b) - mid(b.parentElement.querySelector('[data-sidebar=menu-button]'));
    })`);
    assert.ok(offsets.length > 0, "no badge found");
    assert.deepEqual(offsets.filter((o) => Math.abs(o) > 1), []);
  });
});

test(`mobile ${WIDTH}px /: the unread dot sits on the bell`, { skip }, async () => {
  await withPage("/", async (ev) => {
    const d = await ev(`(() => {
      const b = ${button("Notifications (")};
      const icon = b.querySelector('svg').getBoundingClientRect();
      const dot = b.querySelector('span[aria-hidden]').getBoundingClientRect();
      // Dot centre, as a fraction of the icon's box.
      return { x: (dot.left + dot.width / 2 - icon.left) / icon.width, y: (dot.top + dot.height / 2 - icon.top) / icon.height };
    })()`);
    assert.ok(d.x > 0.5 && d.x <= 1 && d.y >= 0 && d.y < 0.5, `dot centre at ${JSON.stringify(d)} of the bell icon`);
  });
});

// Types into the sign-in form with real input events, then presses Enter.
async function fillAndPressEnter(ev, cmd) {
  for (const [id, text] of [["email", "you@company.com"], ["password", "12345678"]]) {
    await ev(`document.getElementById('${id}').focus()`);
    await cmd("Input.insertText", { text });
  }
  const key = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 };
  await cmd("Input.dispatchKeyEvent", { type: "keyDown", text: "\r", ...key });
  await cmd("Input.dispatchKeyEvent", { type: "keyUp", ...key });
}
const SUBMIT = `document.querySelector('button[form=login-form]')`;

test(`mobile ${WIDTH}px /login: without JavaScript the form stays put`, { skip }, async () => {
  await withPage("/login", async (ev, cmd) => {
    assert.equal(await ev(`${SUBMIT}.disabled`), true);
    await ev(`window.samePage = true`);
    await fillAndPressEnter(ev, cmd);
    await ev(`${SUBMIT}.click()`);
    await new Promise((r) => setTimeout(r, 1000));
    assert.equal(await ev(`window.samePage`), true, "the page was left or reloaded");
    assert.equal(await ev(`location.pathname + location.search`), "/login");
    assert.equal(await ev(`document.getElementById('email').value`), "you@company.com");
  }, WIDTH, { scripts: false });
});

test(`mobile ${WIDTH}px /login: with JavaScript the form signs in`, { skip }, async () => {
  await withPage("/login", async (ev, cmd) => {
    await waitFor(ev, `!${SUBMIT}.disabled`, "the active button");
    assert.equal(await ev(`${SUBMIT}.textContent`), "Sign in");
    await fillAndPressEnter(ev, cmd);
    await waitFor(ev, `${SUBMIT}?.textContent === 'Signing in…'`, "the loading state");
    await waitFor(ev, `location.pathname === '/'`, "the dashboard");
    assert.equal(await ev(`location.search`), "");
  });
});

test("mobile 320px /: no horizontal overflow", { skip }, async () => {
  await withPage("/", async (ev) => {
    const width = await ev(`Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)`);
    assert.ok(width <= 320, `page is ${width}px wide`);
  }, 320);
});

async function waitForFile(file) {
  for (let i = 0; i < 50 && !existsSync(file); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(existsSync(file), `nothing was downloaded: ${path.basename(file)}`);
}

// Clicks the button as a visitor would and reads the file the browser saved.
for (const [range, tab, days] of [["30d", null, 30], ["7d", "7 days", 7]]) {
  test(`mobile ${WIDTH}px /: "Download report" saves the CSV of the ${range} range`, { skip }, async () => {
    const downloadPath = mkdtempSync(path.join(tmpdir(), "ordexa-download-"));
    try {
      await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath });
      await withPage("/", async (ev) => {
        if (tab) {
          // A click before hydration does nothing, so press until the tab is on.
          await waitFor(
            ev,
            `(${button(tab)}.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })), ${button(tab)}.getAttribute('aria-selected') === 'true')`,
            `the ${tab} tab`,
          );
        }
        await ev(`${button("Download report")}.click()`);
        const file = path.join(downloadPath, `ordexa-report-${range}.csv`);
        await waitForFile(file);
        const bytes = readFileSync(file);
        assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "UTF-8 BOM");
        const lines = bytes.toString("utf8").slice(1).split("\r\n");
        assert.equal(lines[0], "Metric,Value,Change,Period");
        assert.ok(lines.includes('Total Revenue,"$45,231.89",+20.1%,vs. last month'), "KPI row");
        assert.equal(lines.filter((l) => /^\d{4}-\d\d-\d\d,\d+$/.test(l)).length, days, "revenue points");
        assert.equal(lines.filter((l) => l.startsWith("ORD-")).length, 12, "orders");
      });
    } finally {
      rmSync(downloadPath, { recursive: true, force: true });
    }
  });
}
