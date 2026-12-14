# Changelog

All notable changes to Ordexa Lite are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Base tests (`npm test`, Node built-in runner, no new dependency): login schema through `zodResolver` (@hookform/resolvers 7) and server rendering of the login, 404 and dashboard pages. `loginSchema` is now exported.
- Test: the server-rendered sidebar emits one `target="_blank" rel="noreferrer"` anchor to the configured store URL per Pro entry (complements the config-level purchase-link guards).

### Changed

- Performance: the revenue chart (recharts) and the ⌘K command palette are now lazy-loaded chunks. Initial JS of the dashboard drops from ~409 kB to ~285 kB gzip, measured on a local production build.

### Fixed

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
