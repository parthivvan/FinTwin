# Implementation Plan — FinTwin Frontend Hardening (Review Update)

## Overview

The goal is unchanged from the original pass: make the **`frontend/` Vite + React app** production-ready (linting, formatting, tests), eliminate dead/duplicated utilities, replace the monolithic state hub with a Context provider and route-level code splitting, harden the API layer and a11y/meta, and drop the unused `dashboard/` scaffold. **This revision reflects a code review of the current working tree** (frontend **and** backend). Most of the original plan is *already implemented and staged/unstaged in the repo*; this document marks what is **DONE**, what **REMAINS**, and the exact steps to finish.

Scope: Frontend hardening only. The **backend (`backend/`), agents, and ML pipeline are out of scope and frozen** (the Vite app `fetch`es `http://localhost:8000` and falls back to the local twin engines when offline).

### Current state summary (from review)

**Already DONE in the working tree:**
- **Context + routing:** `frontend/src/store/FinTwinContext.jsx` (`FinTwinProvider` + `useFinTwin()`) provided in `main.jsx` (inside `BrowserRouter`, wrapped in `React.StrictMode`); `App.jsx` is now a thin shell using `React.lazy` per page, `<ErrorBoundary>`, `<Suspense fallback={<PageFallback/>}>`, and a `*` → `/` redirect. New `PrivacyPage` and `TermsPage` routes added.
- **Tooling:** `eslint.config.js` (flat config, react-hooks/refresh rules), `vitest.config.js`, `playwright.config.js`, `.prettierrc.json`, `.prettierignore`, and `lint`/`lint:fix`/`format`/`format:check`/`test`/`test:run`/`test:watch`/`test:coverage`/`test:e2e*` scripts in `frontend/package.json`. `prop-types` added; `@react-spring/web` removed.
- **Libraries:** `lib/format.js` (canonical `currency`, `toNumber`, `ensureRupees`, `formatMonthLabel`, `formatMonthLong`, `average`, `latestByMonth`, `sortByMonthAsc`, `STORAGE_KEYS`, `loadStoredValue`, `storeValue`); `lib/hooks.js` (`usePageTitle`, `useLocalStorage`); `lib/twinEngine.js` (exports `demoMonths`, `buildProfile`, `buildForecast`, `buildInsight`, `SCENARIO_PRESETS`, `MODEL_OPTIONS`, `simulateLocalScenario`, `evaluateLocalAgents`).
- **API:** `api.js` has a centralized `request(path, {method, body, timeout, auth})` wrapper (AbortController timeout, JSON guard, error normalization, Bearer token), `toBackendMonth()`, streaming chat (`askChatStream`), conversation CRUD, auth, and a re-export `export { SCENARIO_PRESETS, MODEL_OPTIONS, simulateLocalScenario, evaluateLocalAgents, demoMonths } from './lib/twinEngine'` for not-yet-migrated imports.
- **Meta/a11y:** `index.html` has `lang="en"`, meta description, `theme-color`, OG/Twitter, canonical, favicon `<link>`, font `preconnect`, inline theme-init, `<noscript>`. `public/favicon.svg`, `public/CNAME`, `vercel.json` present. `styles.css` has `:focus-visible` (~line 8734). `FinancialHealthGauge.jsx` has `role="img"` + `aria-label`.
- **`dashboard/`:** removed (0 tracked files; path absent).

**Backend (frozen, for reference only):** FastAPI app at `backend/app.py`, `backend/config.py`, `backend/init_db.py`, `backend/schemas.py` (Pydantic `FinancialMonth`, `ScenarioRequest`, `ChatRequest`, `UserCreate/Login`/`Token`, etc.), routers in `backend/api/`, engines in `backend/core/`, agents in `backend/agents/`, training in `backend/training/`, DB in `backend/database/`. `uvicorn app:app` entry confirmed. Not modified.
---

## Types

Plain JavaScript/JSX — no TS conversion in scope. The canonical shapes the frontend already relies on (unchanged from the original plan, confirmed in the reviewed code):

- **`FinancialMonth`** (camelCase value object) — fields `id, month ("YYYY-MM"), activeIncome, passiveIncome, creditScore (0..900), loansOutstanding, emiMonthly, miscellaneousCharges, moneySpent`; serialized via `toBackendMonth()` → snake_case backend `FinancialMonth` (mirrors `backend/schemas.py`).
- **`TwinProfile`** (from `buildProfile`) — `monthsTracked, income, outflow, savings, creditScore, loanBalance, emi, avgIncome, avgOutflow, avgSpent, avgMisc, avgEmi, spendingTrend`.
- **`ForecastPoint`** — `{ month, income, expense, savings, netWorth }` (+ `index`/`debtDrag` added by `simulateLocalScenario`).
- **`AgentVerdict`** — `{ id:'spending|investment|risk|goal', name, icon, color, score(0..100), status, headline, analysis, recommendation }`.
- **`ScenarioPreset` / `ModelOption`** — defined in `lib/twinEngine.js` (`SCENARIO_PRESETS`, `MODEL_OPTIONS`).

No new `prop-types` contracts are strictly required; components already destructure explicit props (e.g. `ScenariosPage({ profile, months, _theme })`). Prop drilling persists at the `App.jsx` level (a `{...commonProps}` bag is still spread — see Remaining item R8).

---

## Files

### Already created / modified (DONE — verify only)

| Path | Status |
|------|--------|
| `frontend/eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `vitest.config.js`, `playwright.config.js`, `vitest.setup.js`, `src/test/setup.js` | DONE |
| `frontend/src/lib/format.js`, `lib/hooks.js`, `lib/twinEngine.js` | DONE |
| `frontend/src/store/FinTwinContext.jsx` | DONE |
| `frontend/src/App.jsx`, `src/main.jsx` | DONE |
| `frontend/src/api.js` (`request()`, stream, re-export) | DONE |
| `frontend/src/components/ErrorBoundary.jsx`, `PageFallback.jsx` | DONE |
| `frontend/src/components/FinancialHealthGauge.jsx` (a11y) | DONE |
| `frontend/index.html`, `public/favicon.svg`, `public/CNAME`, `vercel.json` | DONE |
| `frontend/src/pages/PrivacyPage.jsx`, `TermsPage.jsx`, `ChatPage.css`, `ScenariosPage.jsx` | DONE |
| `frontend/package.json` (scripts + deps), root `package.json` (runner scripts) | DONE |
| `dashboard/**` removal | DONE |
### Remaining file changes (REQUIRED to finish)

| Path | Change |
|------|--------|
| `frontend/src/components/Navbar.jsx` | **Remove the runtime `<style>` injection.** Delete `STYLE_ID`, `FTNAV_CSS`, and the `useInjectedStyles(FTNAV_CSS)` call (currently ~line 606, using `document.getElementById(STYLE_ID)` / `style.id = STYLE_ID`). Move the `ftnav-*` CSS block verbatim into `styles.css`. Behavior otherwise unchanged. |
| `frontend/src/styles.css` | Append the full `ftnav-*` block moved from `Navbar.jsx`; add the `.sr-only` utility (only `:focus-visible` exists today). Do **not** refactor the 3600+ line body. |
| `frontend/src/lib/utils.js` | **Delete** — dead duplicate of `format.js`/`twinEngine.js` (`toNumber`, `currency`, `ensureRupees`, `average`, `latestByMonth`, `readJson`/`writeJson`, `STORAGE_KEYS`, `defaultInsight`, `graphViews`, `spanOptions`, `suggestedQuestions`, `MODEL_OPTIONS`, `SCENARIO_PRESETS`, `evaluateLocalAgents`). Only `utils.test.js` imports it. |
| `frontend/src/lib/utils.test.js` | **Delete or repoint:** port still-valid asserts (INR formatting, `ensureRupees`, engine math) to new `format.test.js`/`twinEngine.test.js`. |
| `frontend/src/pages/ScenariosPage.jsx` | Replace the local `function currency(val){...}` (~line 46) with `currency` imported from `../lib/format`. Keep `usePageTitle`. |
| `frontend/src/pages/Scenariospage.css` | **Delete** (untracked, case-mismatched, imported by nothing — dead file). |
| `frontend/vite.config.js` / `vitest.config.js` | **Resolve the Vitest config conflict:** `vite.config.js` `test` block (setup `./vitest.setup.js`) vs separate `vitest.config.js` (setup `./src/test/setup.js`, which wins). Keep exactly one config + one setup file (recommend `vitest.config.js` + `src/test/setup.js`). |
| `.gitignore` | Add `coverage/`, `frontend/coverage/` (only `.coverage` is listed); optionally add `dashboard/`. |
| `frontend/src/App.jsx` | **(Optional R8)** Stop spreading `{...commonProps}`; pass only the explicit props each page needs (pages already destructure explicit props). |
| `README.md` (root / frontend) | Verify docs note single-frontend arch, new lint/test commands, `dashboard/` removal. Text only. |

### New test files (REQUIRED)

| Path | Purpose |
|------|---------|
| `frontend/src/__tests__/format.test.js` | Port `currency`/`ensureRupees`/`average`/`latestByMonth`/`formatMonthLabel` asserts. |
| `frontend/src/__tests__/twinEngine.test.js` | `buildProfile`/`buildForecast`/`buildInsight`/`simulateLocalScenario`/`evaluateLocalAgents` + preset/model shape. |
| `frontend/src/__tests__/FinTwinContext.test.jsx` | Theme toggle + demo seed persistence (mocked `fetch`). |
| `frontend/src/__tests__/AuthPage.test.jsx` | Login/register + error banner (mocked `fetch`). |
| `frontend/src/__tests__/Navbar.test.jsx` | Active route, theme toggle, logout (context + `MemoryRouter`). |
| `frontend/src/__tests__/App.test.jsx` | Route smoke test + `*` → `/` redirect (mocked lazy pages). |
---

## Functions

### DONE
- `lib/format.js`: `currency, toNumber, ensureRupees, formatMonthLabel, formatMonthLong, average, latestByMonth, sortByMonthAsc, loadStoredValue, storeValue` (+ `STORAGE_KEYS`).
- `lib/hooks.js`: `usePageTitle`, `useLocalStorage`.
- `lib/twinEngine.js`: `buildProfile, buildForecast, buildInsight, simulateLocalScenario, evaluateLocalAgents` + consts `demoMonths, SCENARIO_PRESETS, MODEL_OPTIONS`.
- `api.js`: `request()` wrapper; `toBackendMonth`; `askChat`, `askChatStream`, auth/conversation/dataset/month functions; re-export of engine symbols from `twinEngine`.

### REMAINING
- **Remove** local `currency` in `ScenariosPage.jsx`; import from `lib/format`.
- **Remove** all duplicated helpers in `lib/utils.js` (delete file) and re-home its tested behavior.
- **Remove** `STYLE_ID`/`FTNAV_CSS`/`useInjectedStyles` in `Navbar.jsx` (fold CSS into `styles.css`).

---

## Classes / Components

### DONE
- `FinTwinProvider` + `useFinTwin()` in `store/FinTwinContext.jsx` (throws outside provider); provided in `main.jsx`.
- `ErrorBoundary` (class, fallback + Reload) wrapping `<Routes>`; `PageFallback` `<Suspense>` fallback.
- Thin `App.jsx` router shell with `lazy()` pages.
- `FinancialHealthGauge` a11y pass.

### REMAINING
- `Navbar.jsx` — remove the runtime style-injection effect (keep `isRouteActive`, nav, theme, logout).
- `ScenariosPage` — use shared `currency`; add a component-level unit test.

---

## Dependencies

Current `frontend/package.json` (verified) already satisfies the original plan: deps include `prop-types` (+ React/ReactDOM, router, recharts, lucide, framer-motion, clsx, tailwind-merge, tailwind); devDeps include eslint tooling, prettier, vitest, jsdom, testing-library, playwright. **`@react-spring/web` is already gone.** No dependency changes required. (Note: `eslint-plugin-jsx-a11y` from the original plan is **not** present; current `eslint.config.js` does not load it — add it only if stricter WCAG linting is desired.)
---

## Testing

- **Existing:** `api.test.js`, `chat.test.jsx`, `hygiene.test.js`, `lib/utils.test.js` (the last depends on the dead `lib/utils.js` → must be repointed/deleted). Hooks: `vitest.setup.js`/`src/test/setup.js` (jest-dom), jsdom env.
- **Required additions:** `format.test.js`, `twinEngine.test.js`, `FinTwinContext.test.jsx`, `AuthPage.test.jsx`, `Navbar.test.jsx`, `App.test.jsx` (see Files). Mock `fetch` so tests are hermetic (no backend).
- **Validation gates:** `npm run lint` (0 errors) → `npm run test:run` green → `npm run build` succeeds → `npm run preview` smoke-test of every route + offline chat fallback. Resolve the duplicate Vitest config first so `test` uses the intended setup file.

---

## Implementation Order

1. **Verify baseline:** run `npm run build` and `npm run test:run` in `frontend/`; capture current errors.
2. **Navbar CSS** — move `FTNAV_CSS` block into `styles.css`, delete `STYLE_ID`/`FTNAV_CSS`/`useInjectedStyles`; grep for `ftnav-styles`; `build`/`preview` check.
3. **Delete dead code** — remove `lib/utils.js`; port valid asserts to `format.test.js`/`twinEngine.test.js`; delete `utils.test.js` and orphaned `Scenariospage.css`; grep to confirm no imports reference them.
4. **Consolidate Vitest config** — keep one config + one setup file (recommend `vitest.config.js` + `src/test/setup.js`); confirm `npm run test:run` picks the right setup.
5. **Centralize ScenariosPage currency** — import `currency` from `lib/format`; remove local helper.
6. **Testing suite** — add `format`, `twinEngine`, `FinTwinContext`, `AuthPage`, `Navbar`, `App` tests; run green.
7. **.gitignore / docs** — add `coverage/` + `frontend/coverage/`; verify README reflects single frontend + new commands + `dashboard/` removal.
8. **(Optional R8)** Remove the `{...commonProps}` bag in `App.jsx`; pass explicit props.
9. **Final validation** — `lint` (0 errors), `test:run` green, `build` success, `preview` per-route smoke + offline fallback; re-grep to confirm no refs to `lib/utils`, `Scenariospage.css`, `@react-spring`, or `dashboard/`.

> Guard-rails: (1) Do **not** refactor the CSS bodies of `styles.css`/`LandingPage.css`/`ChatPage.css` — move the Navbar `ftnav-*` block verbatim only. (2) Preserve the local-first twin fallback so the app works offline. (3) Backend/agents/ML remain frozen — no edits. (4) Keep lint rules permissive (hooks/refresh) with no stylistic max-lines gate.