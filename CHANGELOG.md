# Changelog

All notable changes to Ordexa Lite are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Security

- Lockfile refreshed within the declared ranges (`package.json` unchanged) to clear every `npm audit` finding, including `es-toolkit` (pulled in by recharts) and development tooling. Dependabot now ignores major version updates; security updates still come through.

### Fixed

- Recent Orders: the "Amount" header now shows how the table is sorted (up, down or both arrows) and exposes it to assistive technology with `aria-sort`. Columns without a sort button carry no `aria-sort`. No text changed.
- The static export can be served under a path, as GitHub Pages does for a repository: `STATIC_EXPORT=1 BASE_PATH=/<repo> npm run build` prefixes links, assets, `sitemap.xml` and `robots.txt` (before, every stylesheet and script returned 404 there). Missing or extra slashes are corrected, any other invalid value stops the build with a message. Without the variable, the export is unchanged. Covered by `tests/base-path.test.mjs`, which builds and crawls both exports.
- README: the quickstart now asks for Node.js 22.12 or newer instead of 20.9, because `npm test` finds no tests on Node 20 (the quoted glob is not expanded there). A new test (`tests/node-version.test.mjs`) fails if the README and the CI workflow name different Node.js major versions. The comment in `config/menu.ts` now points to the "New page" row of the README's "Customizing" table, not to a section that does not exist.
- Mobile sidebar drawer: it has a 44 px close button (the existing "Close" label, for screen readers) and closes when a link is followed.
- Sidebar: the links are in a `<nav>`, and the current page carries `aria-current`.
- Command palette: its title and description are rendered inside the dialog they name.
- Notifications: selecting one marks it as read; the unread count and dots follow (until the page is reloaded).
- Revenue: the 7, 30 and 90 day ranges are cut from one 90 day series, so a day has the same amount in all three. The demo totals of the 7 and 30 day ranges change accordingly, in the chart and in the CSV report.
- Revenue card: below 640 px the range tabs go under the text instead of squeezing it into a narrow column, and the tabs are tied to the chart's panel.
- Recent Orders: a third press on "Amount" restores the initial order. "Copy order ID" is disabled where the browser offers no clipboard, and a refused copy no longer raises an unhandled error.
- Ctrl/Cmd+K and Ctrl/Cmd+B work with Caps Lock on. With Shift they are left to the browser.
- The order row menu no longer offers "View details" and "Refund order", which did nothing; "Copy order ID" stays. The ⌘K palette no longer draws a "Pro" heading with nothing under it. README screenshots and banner no longer show the removed "General / Support" sidebar entries.
- Entries and links that led to no page are removed: "Support" in the sidebar and ⌘K palette (with its now empty "General" section), "Profile" and "Settings" in the user menu, and "Forgot password?" and "Sign up" on the sign-in page. No text added. The link tests no longer accept `#`.
- "Download report" did nothing. It now downloads a CSV built in the browser (also in the static export): the four KPIs, the revenue series of the range selected on the chart, and the recent orders (in their default order, whatever the table is sorted by). UTF-8 with BOM, quoted per RFC 4180, and text that a spreadsheet would run as a formula is prefixed with `'`.
- The page header's button skeleton is 44 px tall on mobile, like the button it stands for (it was 36 px). The mobile tests now fail if they measure a drawer that is not open, instead of measuring the whole page.
- The mobile tests no longer fail at random on a busy machine: they wait for the drawer, menus and command palette to stop moving (10 s at most, then a clear failure) instead of a fixed 800 ms, and for the mobile layout before tapping the sidebar button. README and code comment now name TanStack Table v9.
- Sign-in form: explicit submit method.

### Added

- Mobile tests (`tests/mobile.test.mjs`, 375x812 with touch emulation, real headless Chromium driven over the DevTools protocol by Node itself, no new dependency): no horizontal overflow, pinch-zoom allowed, and tap targets of at least 44x44 px on the dashboard and sign-in page as loaded, in the sidebar drawer, in the theme, user, order-row and notifications menus and in the command palette; also checks the drawer badges and the unread dot stay in place, and that the dashboard does not scroll sideways at 320 px. Skipped without a current build or a Chromium; `E2E_REQUIRE=1` makes the skip a failure.

- `sitemap.xml` and `robots.txt` (`app/sitemap.ts`, `app/robots.ts`; the repo had neither), built from `config/site.ts`, also emitted by the static export. Dead-link and sitemap tests (`tests/links.test.mjs`, plus a live check in the e2e suite): every internal link is an existing route, external links are parsable https URLs, README relative links and images exist, the sitemap lists exactly the public routes with unique absolute URLs. Offline, no new dependency, no text changed.
- Tests for the 404 page and error handling (`tests/errors.test.mjs`, plus a nested-path 404 check in the e2e suite): dashboard error boundary and root `global-error` (message, digest or fallback, no raw error text leaked, "Try again" calls `reset`), client/server component guards, chrome-free 404 with one way back, and 404 status on nested unknown paths. Tests only, no text changed.
- End-to-end tests of the demo (`tests/e2e.test.mjs`, no new dependency, no browser): starts `next start` on 127.0.0.1 and checks the sign-in page, the dashboard (KPIs, revenue card, every mock order with customer, status, amount and row actions), the sidebar cookie, the 404 page and share metadata. Skipped when there is no build (`npm run build` first). No text changed.
- Share metadata (no text changed): Open Graph (`website`, name, description; no `og:url`, so crawlers use each page's own URL) and Twitter `summary` card on every page, reusing `config/site.ts` (`config/metadata.ts`). Covered by `tests/metadata.test.mjs`, which also guards the title template, description and absolute https URL.
- Static demo export: `STATIC_EXPORT=1 npm run build` writes a deployable static site to `out/` (documented in the README). The default build is unchanged; in the export the sidebar always starts expanded.
- Base tests (`npm test`, Node built-in runner, no new dependency): login schema through `zodResolver` (@hookform/resolvers 7) and server rendering of the login, 404 and dashboard pages. `loginSchema` is now exported.
- Test: the server-rendered sidebar emits one `target="_blank" rel="noreferrer"` anchor to the configured store URL per Pro entry (complements the config-level purchase-link guards).

### Changed

- Below the `md` breakpoint (mobile only, desktop unchanged, no text changed): buttons, inputs, tab triggers, sidebar menu items and the sign-in links are at least 44 px tall (icon buttons 44x44), as are dropdown menu items and the dialog close button; the header search is an icon button under `sm`; the page no longer scrolls sideways at 375 px (`min-w-0` on the sidebar inset).
- Performance: the revenue chart (recharts) and the ⌘K command palette are now lazy-loaded chunks. Initial JS of the dashboard drops from ~409 kB to ~285 kB gzip, measured on a local production build.

### Fixed

- Accessibility (no visible text changed): dark-theme destructive buttons and the orange light preset now reach WCAG AA 4.5:1 text contrast; login errors are linked to their inputs (`aria-describedby`) and announced (`role="alert"`); the ⌘K trigger keeps its name on small screens and the palette input has an accessible name. Covered by `tests/a11y.test.mjs`.
- README: quickstart now documents `npm ci`, the Node.js 20.9+ requirement, `npm run build` / `npm start`, and the typecheck command (`npx next typegen` is needed before `tsc` on a fresh clone).

## [1.0.0] - 2026-08-08

Initial release — the free core of Ordexa Pro v1.4.0.

### Added

- E-commerce dashboard: KPI stat cards with trends, revenue area chart with
  7/30/90-day ranges, recent-orders table with sorting.
- Configuration-driven sidebar + ⌘K command menu from one typed config.
- Collapsible sidebar (icon mode, mobile drawer, cookie-persisted state),
  sticky glassmorphism header, dark/light mode.
- Generic strictly-typed `DataTable` on TanStack Table v8.
- Colorblind-validated chart palette, stepped per theme.
- `/login` with react-hook-form + Zod validation.
- Styled 404, error boundaries, streaming skeletons.
