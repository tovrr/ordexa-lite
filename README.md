<p align="center">
  <img src=".github/assets/lite-banner-1280x640.png" alt="Ordexa Lite — free Next.js admin dashboard starter" width="100%" />
</p>

<h1 align="center">Ordexa Lite</h1>

<p align="center">
  <strong>The free Next.js admin starter that feels paid.</strong><br />
  Production-quality dashboard, charts, typed data table, ⌘K menu, auth, and flawless dark mode — MIT-licensed.
</p>

<p align="center">
  <a href="https://ordexa-lite.netlify.app"><img src="https://img.shields.io/badge/Live_Demo-ordexa--lite.netlify.app-00c7b7" alt="Live Demo" /></a>
  <a href="https://devforge.systems/products/ordexa?utm_source=ordexa-lite"><img src="https://img.shields.io/badge/Ordexa_Pro-get_the_full_template-5b5bd6" alt="Get Ordexa Pro" /></a>
  <img src="https://img.shields.io/badge/Next.js-16-black" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license" />
</p>

---

## Why this one?

Most free admin starters are either a screenshot with half the code missing, or
a decade of jQuery in a trench coat. Ordexa Lite is the **actual core of a
commercial template** — same architecture, same code quality, no strings:

- ⚡ **Current stack, no legacy** — Next.js 16 App Router, React 19, Tailwind
  CSS v4 (CSS-token theming), shadcn/ui, TanStack Table v9.
- 🧭 **Config-driven navigation** — the sidebar *and* the ⌘K command menu
  render from one typed config file. Add a page, add one entry, done.
- 📊 **Charts you can trust** — the palette is colorblind-validated (CVD ΔE
  checks on adjacent pairs), tuned separately for light and dark.
- 🧱 **A DataTable worth reusing** — strictly typed generics on TanStack v9,
  sorting wired up, drop in your own columns.
- 🌗 **Dark mode done right** — class-based, flash-free, every token designed
  for both themes.
- 🛡️ **Strict TypeScript + JSDoc on everything**, zero TODOs, and mock data
  whose types double as your API contract.

| Light | Dark |
| --- | --- |
| ![Dashboard, light theme](.github/assets/lite-light.png) | ![Dashboard, dark theme](.github/assets/lite-dark.png) |

## Quickstart

```bash
git clone https://github.com/tovrr/ordexa-lite
cd ordexa-lite
npm ci          # or `npm install`
npm run dev
```

Requires Node.js 22.12 or newer. Open [http://localhost:3000](http://localhost:3000)
(the dashboard is at `/`, the login page at `/login`). No env vars, no external
services — it just runs.

### Production build

```bash
npm run build
npm start       # serves on http://localhost:3000 (PORT=4000 npm start to change it)
```

### Static demo export

Lite has no API routes or server-only features, so the demo can be served
from any static host (Netlify, GitHub Pages, S3, `python3 -m http.server`):

```bash
STATIC_EXPORT=1 npm run build   # writes the static site to ./out
npx serve out                   # or any static file server, to preview it
```

GitHub Pages serves a repository under `/<repo>/`: build with
`STATIC_EXPORT=1 BASE_PATH=/<repo> npm run build`.

`STATIC_EXPORT=1` switches on `output: "export"` (see `next.config.ts`).
Without it, the build is the regular server build above. Differences in the
static site: the sidebar always starts expanded (its saved state is read from
a cookie by the server, which a static site doesn't have), and `/login` is
served as `/login/`. Deploying `out/` is up to you; nothing here publishes it.

### Checks

```bash
npm run lint
npm test
npx next typegen && npx tsc --noEmit   # typecheck
```

`npx next typegen` generates the `LayoutProps` route types used by the
layouts. On a fresh clone, run it (or `npm run dev` / `npm run build` once)
before `tsc`, otherwise `tsc` reports `Cannot find name 'LayoutProps'`.

## Customizing

| Change | Where |
| --- | --- |
| Branding (name, links) | `config/site.ts` |
| Navigation & ⌘K menu | `config/menu.ts` — typed links, badges, collapsible groups |
| Colors, radius, charts | `app/globals.css` — every token, Tailwind v4, no config file |
| Demo data → your API | `lib/mock-data.ts` — keep the exported types as your contract |
| New page | Create `app/(dashboard)/your-page/page.tsx`, add one menu entry |

## Ordexa Pro

Lite is the free core of [**Ordexa Pro**](https://devforge.systems/products/ordexa?utm_source=ordexa-lite):
the same architecture with the rest of the app already built. Try the
[Pro live demo](https://demos.devforge.systems/ordexa) first, or
[get Ordexa Pro](https://devforge.systems/products/ordexa?utm_source=ordexa-lite).
What Pro adds to Lite:

| | Lite (free) | [Pro](https://devforge.systems/products/ordexa?utm_source=ordexa-lite) |
| --- | :-: | :-: |
| E-commerce dashboard | ✅ | ✅ |
| SaaS dashboard + Analytics page | — | ✅ |
| Orders / Products / Customers management | — | ✅ |
| DataTable: search, faceted filters, pagination, column toggle | — | ✅ |
| Auth: register, forgot & reset password | login only | ✅ |
| Settings (react-hook-form + Zod cookbook) | — | ✅ |
| Pricing, printable invoice, profile pages | — | ✅ |
| 4 switchable brand presets | — | ✅ |
| Full RTL with live toggle | — | ✅ |

<p align="center">
  <a href="https://devforge.systems/products/ordexa?utm_source=ordexa-lite"><strong>Get Ordexa Pro →</strong></a>
</p>

## Support the project

If Lite saves you time, **star the repo** ⭐ — it's how other developers find
it — and tell us what you build. Issues and suggestions welcome.

## License

MIT — free for personal and commercial use. See [LICENSE.md](./LICENSE.md).
Built on Next.js, React, Tailwind CSS, Radix UI, shadcn/ui, TanStack Table,
Recharts, react-hook-form, Zod, next-themes, and Lucide — all MIT.
