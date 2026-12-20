# UI/UX review

## Project understanding (read-only discovery)

SnapShare serves authenticated owners who upload private files/save code, then create password-protected 24-hour, one-claim links. Recipients use a separate public password/claim/download flow. Quarantined files cannot be shared until trusted scanning; the redesign must preserve that restriction and the distinction between claims and saved downloads.

Stack: React 19, TypeScript, Vite 7, React Router 7, TanStack Query 5, Tailwind 4 with primarily plain global CSS, CVA/Radix Slot Button, Lucide icons and Prism highlighting. Existing dependencies are installed and the local Vite/API services are running. No new library is needed. Commands: pnpm lint, typecheck, test, build, test:browser, test:browser:workspace. Browser tests isolate their own Mongo/Redis/Moto and support alternate ports.

Map: apps/web/src/app/App.tsx owns routes, auth and dashboard layout; features/workspace has multipart UI and snippet editor; features/shares has creation/history, detail panel, recipient page and notifications; features/analytics has totals/storage/chart/table; features/auth owns session query; lib/api and resource-api own requests. main.tsx supplies QueryClient/BrowserRouter. styles.css owns the visual system; components/ui/button.tsx is the only original shared visual primitive. No asset/font pipeline beyond system fonts and Lucide. Docs phase-2 through phase-6 explain policy and current runtime limits; README includes architecture and user flows. No CONTRIBUTING/CHANGELOG/AGENTS files were found.

Screens: / redirects to /dashboard; /signin; /signup; protected /dashboard (files, snippets, shares/history/details/filter/pagination, notifications/read/pagination, analytics/period/table); /s/:token (loading, invalid, error, password, claimed, download-requested); catch-all 404; session loading/error. Main flows: register/sign in/out, upload/pause/resume/abort, snippet create/preview/copy, share/create/copy/revoke, recipient claim/download/recovery, owner history/details, mark-read and analytics.

Brand: thoughtful, temporary, quiet and trustworthy; sage surfaces, forest-green actions, friendly editorial headings. Evolve that identity without gradients or new artwork. Baseline live desktop/mobile signin captured in test-results/ui-before-signin-*.png; existing genuine authenticated/public screenshots and test flows reviewed. Initial codebase was clean on commit 69df1b1.

## Prioritized audit and planned fixes

| Screen | Severity | Problem and user impact | Planned fix |
|---|---|---|---|
| All | High | 9?14px secondary text and faint gray copy obscure limits, labels and warnings | 16px body/forms, 14px readable supporting text, verified text contrast tokens |
| All | High | Small buttons are 36px tall; raw retry buttons lack consistent focus/shape | One Button system with 44px minimum targets, danger variant, visible focus and disabled states |
| All | Medium | One minified stylesheet repeats colors/radii and overrides navigation behavior | Named tokens and organized component CSS; remove obsolete scaffold styling |
| Auth | Medium | Tiny labels/help text; footer and large story area compete with form; ambiguous page heading semantics | Strong form h1, balanced split layout, helpful labels and mobile spacing |
| Dashboard | High | Long scroll hides navigation; equal-looking sections make core tasks hard to scan | Sticky section navigation with icons, clear creation/history groups, consistent section headers |
| Files | High | No pre-upload scan warning; native picker/drop area has little hierarchy | Visible scan note, clear supported formats/limits, styled native file picker, selected-file feedback |
| Files/snippets | Medium | Plain loading/empty paragraphs don't explain next step | Reusable LoadingState/EmptyState; retain upload/resume/save logic |
| Snippets | Medium | Dense editor labels and small byte count; preview competes with form | Editor-specific surface, associated helper, readable expandable saved rows |
| Shares/history | High | Fixed policy/failed-download semantics buried in a paragraph; inconsistent filter and crowded actions | Policy chips, prominent single-claim warning, shared select styling, responsive rows, destructive styling |
| Shares/history | Medium | Empty filtered result says no shares yet even if shares exist | Context-aware empty result and reset-filter affordance |
| Details | Medium | Inline region opens below long history without directing keyboard users | Focusable labelled region, scroll/focus on mount, return focus on close |
| Notifications | Medium | Unread entries look like read ones; empty/error feedback generic | Textual unread marker, clearer empty state, consistent retry UI |
| Analytics | Medium | Tiny chart dates, color-only legend, crowded metrics and text-heavy limitations | Readable labels, explicit legend/swatch shapes, accessible table, responsive summaries |
| Recipient | High | Irreversible claim warning is easy to miss; bare loading/error presentation | Shared brand/header/feedback, focused card, visible one-time warning before submit |
| 404/session | Medium | Unstyled full-screen text and poor recovery hierarchy | Branded status page with clear heading and recovery action |
| All | Medium | No reduced-motion treatment or skip link; inconsistent input/summary focus | Skip link, global focus system, reduced-motion override and anchor offsets |

## Design direction

Light-only, quiet utility with editorial headings and sturdy controls. Warm off-white canvas, white panels, sage supporting surfaces, forest primary, distinct amber warning/red danger. System sans (Segoe UI, system-ui), system monospace for code. 4px base spacing; body 16/1.6; support 14/1.6; headings 20/28/36/56 responsive. Radius 8/12/20; restrained shadows on raised panels and focus. Shared Button, Brand, SectionHeading, LoadingState, EmptyState and Notice primitives. Preserve all API contracts, routes, state/data flows and backend files. Dark mode is deferred to avoid an incomplete theme, especially Prism and semantic states.

## Implementation and verification

Implemented in the frontend only; no backend, database or environment changes.

- Shared Button, Brand, SectionHeading, LoadingState, EmptyState and Notice primitives, plus a tokenized stylesheet.
- 16px body/form text, 44px minimum targets, visible focus, skip link and reduced-motion support.
- Focus management: created share link, claimed download heading and share-details return focus.
- Auth error is linked to the form with `aria-describedby`.

Verification: `pnpm lint`, `pnpm typecheck`, `pnpm test` (48 passed), `pnpm build` and `pnpm test:browser:ui` (24 viewport checks, keyboard/focus, contrast, reduced motion) passed locally. The ui test uses mocked API fixtures. `test:browser:workspace` needs Redis and runs in CI. Screenshots: `docs/screenshots/ui-*.png`.
