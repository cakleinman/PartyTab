# PartyTab — Claude Code Instructions

## What Is This?

PartyTab is a group expense-splitting web app. Users create tabs, invite friends, track expenses with even or custom splits, and settle up with minimal transfers. Pro subscribers get AI-powered receipt scanning, item-level claiming, and automated payment reminders.

**Production URL:** https://partytab.app
**Current version:** 1.2.2 (generated share cards for every page)

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router) | 16.x |
| UI | React | 19.x |
| Language | TypeScript (strict) | 5.x |
| Database | PostgreSQL (Supabase-hosted) | 16 |
| ORM | Prisma | 6.x |
| Auth | NextAuth v5 (beta) | 5.0.0-beta.30 |
| Styling | Tailwind CSS | 4.x |
| Payments | Stripe | 20.x |
| Storage | Supabase (receipt images only) | — |
| Email | Postmark | — |
| AI | Anthropic Claude (receipt parsing) | claude-sonnet-4 |
| Rate Limiting | Upstash Redis (optional, in-memory fallback) | — |
| Testing | Vitest (unit), Playwright (E2E) | 3.x / 1.x |
| Deployment | Vercel (auto-deploy from `main`) | — |

## Commands

```bash
npm run dev              # Dev server (port 3000)
npm run build            # Production build (runs prisma generate)
npm run test             # Vitest unit tests (~219 cases across 26 files)
npm run test:e2e         # Playwright E2E tests
npm run lint             # ESLint
npm run typecheck        # TypeScript type checking
npm run db:migrate       # Run Prisma migrations (dev)
npm run db:seed          # Seed demo data
npm run db:reset         # Reset DB + seed
```

## Project Structure

```
app/
  api/                   # ~60 route handlers (Next.js Route Handlers)
  components/            # Shared React components (including split/ subdirectory)
  hooks/                 # Custom hooks (usePushNotifications)
  share/                 # Public shareable tab summary pages (no auth)
  tabs/                  # Core app pages (tab dashboard, expenses, settlement)
  settings/              # Account settings page (payment methods, profile, danger zone)
  idkyp/                 # "I Don't Know, You Pick" — restaurant-decision feature (PARKED: off unless NEXT_PUBLIC_IDKYP_ENABLED=true)
  auth/ login/ signin/ register/ join/ claim/  # Auth flows
  upgrade/ feedback/ demo/ how-it-works/       # App pages
  blog/ use-cases/ compare/ privacy/ terms/    # SEO/marketing/legal

lib/
  api/                   # errors.ts, guards.ts, handler.ts, response.ts
  auth/                  # config.ts, pin.ts, password.ts, entitlements.ts, merge.ts
  billing/               # usage.ts (receipt quota tracking)
  db/                    # prisma.ts (singleton client)
  email/                 # client.ts (Postmark + escapeHtml)
  idkyp/                 # types.ts, places.ts (Google Places client), geo.ts (distance + isOpenAt),
                         # usage.ts (freemium quota), budget.ts (Places spend cap), flag.ts (isIdkypEnabled), filters.ts,
                         # elimination.ts, meal.ts, data.ts (demo)
  money/                 # cents.ts (parsing/formatting), allocation.ts (distribution)
  payment/               # venmo.ts (deep link utilities)
  notifications/         # create.ts (in-app notifications)
  og/                    # cards.tsx (share card designs + renderOgImage), assets.ts (fonts + logo), theme.ts
  passkeys/              # WebAuthn passkey helpers (challenge issuance, verification)
  push/                  # server.ts (VAPID push)
  receipts/              # parser.ts (Claude AI receipt parsing)
  reminders/             # runner.ts (cron job logic)
  session/               # session.ts, parse.ts (cookie-based sessions)
  settlement/            # computeSettlement.ts (greedy algorithm)
  stripe/                # client.ts, billing.ts (checkout, portal, sync)
  supabase/              # client.ts (storage for receipts)
  upstash/               # client.ts (Redis rate limiting)
  validators/            # schemas.ts (Zod), splits.ts (split validation)

assets/og/               # Fonts (Space Grotesk, Work Sans WOFF) + transparent pizza logo for share cards
tests/                   # Vitest unit tests
e2e/                     # Playwright E2E tests
prisma/                  # schema.prisma + migrations (12 migration files)
```

## Key Architecture

- **API patterns:** Two valid patterns — manual try/catch (most routes) and `withApiHandler`/`withSimpleApiHandler` wrappers (newer routes). Prefer wrappers for new routes. See `.claude/rules/api-patterns.md`.
- **Guards** (`lib/api/guards.ts`): `getUserFromSession()`, `requireUser()`, `requireTab()`, `requireOpenTab()`, `requireParticipant()`
- **Validators** (`lib/validators/schemas.ts`): `parseUuid()`, `parseEmail()`, `parseDisplayName()`, `parseAmountToCents()`, `parseSplits()`, `EMAIL_REGEX`
- **Money:** All USD cents (integers). Never floats. See `.claude/rules/database-and-money.md`.
- **Auth:** Three modes coexist — Guest PIN (cookie), Email/Password (NextAuth), Google OAuth (NextAuth). Guest merging via `/auth/merge-confirm`.
- **Pro features** gated by `canUseProFeatures(userId)`: reminders, 15/month receipt quota. Receipt scanning is available to all users (free: 2/month, Pro: 15/month) via `canScanReceipt()`.
- **Estimated expenses:** Expenses can be marked `isEstimate: true` for pre-trip planning. Visual cues (dashed borders, "~" prefix) distinguish estimates from confirmed expenses.
- **Shareable cards:** Tabs can generate a `shareToken` for public summary pages at `/share/[token]` with OG image previews.
- **Link previews (OG images):** Generated, not screenshots. `app/opengraph-image.tsx` (home), one `opengraph-image.tsx` per marketing page that reads `metadata` from its `./page` (title/description single-sourced), and `app/share/[token]/opengraph-image.tsx` (live tab data). All built from `lib/og/cards.tsx`; Next also emits them as `twitter:image`. Pages without their own card inherit the home card.
- **Payment methods:** Users save Venmo/Zelle/PayPal/CashApp/Custom handles. Settlement page shows payee's methods with Venmo deep links. One method per type per user (`@@unique([userId, type])`).

## Code Style

- **Formatting:** Prettier — double quotes, trailing commas, 100-char width
- **TypeScript:** Strict mode. Path alias `@/*` maps to project root.
- **Imports:** Use `@/lib/...`, `@/app/...` absolute imports
- **Components:** Prefer `'use client'` only when needed (forms, interactivity)
- **Shared utilities — check before creating new helpers:**
  - `LoadingSpinner` from `@/app/components/LoadingSpinner`
  - `escapeHtml` from `@/lib/email/client`
  - `EMAIL_REGEX` from `@/lib/validators/schemas`

## Gotchas

- `parseEmail()` throws `ZodError`, not `ApiError` — use `EMAIL_REGEX.test()` for optional email validation
- Participant `id` ≠ User `id` — expense splits and settlements reference `participantId`, not `userId`
- Session parsing is in `lib/session/parse.ts` (extracted to avoid circular deps)
- Guest cookie is `partytab_session` with HMAC-SHA256 — don't confuse with NextAuth session
- Supabase is used ONLY for file storage (receipts) — all data lives in Prisma/PostgreSQL
- Rate limiting falls back to in-memory Maps when Upstash is not configured
- **Share cards (satori):** every element with >1 child needs `display: "flex"`, text + `{expr}` counts as two children, no emoji, WOFF/TTF only. A violation 500s the image (the home card was silently broken Sep–Dec 2026). `tests/og-cards.test.tsx` renders every card; new blog/use-case/compare pages need a sibling `opengraph-image.tsx` (the test enforces it — copy one from a neighbor).
- **IDKYP is parked:** page, header icon and all `/api/idkyp/*` routes 404 unless `NEXT_PUBLIC_IDKYP_ENABLED=true` (inlined at build — redeploy after changing). CI E2E sets it so the spec still runs.
- **IDKYP:** places data must come from the server-side proxy at `/api/idkyp/places` — never expose `GOOGLE_PLACES_API_KEY` to the client. Freemium quota = 4 decisions/month free, unlimited for Pro (`lib/idkyp/usage.ts`).
- **IDKYP cost:** every billable Google call must go through `reservePlacesCall()` (`lib/idkyp/budget.ts`, Postgres-backed daily/monthly/per-user caps). Never resolve photos or call Place Details eagerly in search — photos are lazy `/api/idkyp/photo` proxy URLs. An unbounded fan-out here once cost ~$70.

## Environment Variables

**Required:** `DATABASE_URL`, `SESSION_SECRET`, `APP_BASE_URL`, `AUTH_SECRET`

**Optional (features degrade gracefully):** `GOOGLE_CLIENT_ID`/`SECRET`, `STRIPE_SECRET_KEY` + price IDs, `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `POSTMARK_SERVER_TOKEN`, `UPSTASH_REDIS_REST_URL`/`TOKEN`, `PUSH_VAPID_PUBLIC_KEY`/`PRIVATE_KEY`, `NEXT_PUBLIC_IDKYP_ENABLED` (IDKYP on/off, default off), `GOOGLE_PLACES_API_KEY` (IDKYP), `IDKYP_PLACES_DAILY_CALL_LIMIT` (100) / `IDKYP_PLACES_MONTHLY_CALL_LIMIT` (1000) / `IDKYP_PLACES_USER_DAILY_CALL_LIMIT` (40) — 0 = kill switch, `IDKYP_PLACES_MAX_PAGES` (1–3, default 1), `IDKYP_PLACES_CACHE_TTL_SECONDS` (6h)

## Deployment

- **Platform:** Vercel (auto-deploy from `main`)
- **Cron:** `/api/reminders/run` daily at 2 PM UTC
- **CI:** GitHub Actions — lint, typecheck, test (parallel) → E2E (sequential)

### Changelog

- **1.2.2** — Proper share cards. Replaced the broken generated home card (satori layout error, failing since Sep 13) and the interim homepage screenshot with designed cards in `lib/og/cards.tsx`: brand fonts, pizza logo, a settle-up mock on the home card, titled cards for all 46 marketing pages, restyled tab share cards. Static cards prerender at build so a broken layout fails the deploy. Removed `lib/seo.ts` and `public/og-image.png`. Counts: 219 tests / 26 files.
- **1.2.1** — IDKYP Places cost controls after a ~$70 Google bill. Search was fanning out to up to ~243 billable calls (3 Text Search pages + 60 Place Details photo fallbacks + 180 eager photo lookups) and re-firing on every pin drag. Now: 1 Text Search page per cache miss, no Details calls, photos resolved lazily via `/api/idkyp/photo`, cache snapped to ~1 km grid + radius buckets (6h TTL), Postgres-backed spend caps (`IdkypPlacesBudget` model, `lib/idkyp/budget.ts`) that fall back to demo data/placeholders, and searches blocked once the free decision quota is used. IDKYP parked (hidden + 404) behind `NEXT_PUBLIC_IDKYP_ENABLED`. Counts: 216 tests / 25 files, 12 migrations, ~60 routes.
- **1.2.0** — IDKYP shipped and iterated. Phases 4–8 layered onto v1: animations + a11y + auto-geolocation (Phase 4), real Places photos + openNow + hours (Phase 5), auto-route directions (Phase 6), auto-search on pin/radius + When picker + photo gallery + styled markers (Phase 7), Text Search pagination (60 results across 3 pages, Phase 8). Now-mode filter respects `openNow=false`; Custom mode + Now-mode `openNow=null` fallback compute from `regularOpeningHours.periods` via `isOpenAt(periods, date)` in `lib/idkyp/geo.ts`. Inline help banner when geolocation is denied. Photo-resolution telemetry warns when Places returns no photos. Counts: 183 tests / 22 files, 11 migrations, ~59 routes.
- **1.1.0** — IDKYP feature scaffolding: new `/idkyp` page, `lib/idkyp/` modules, three `/api/idkyp/*` stub routes (501 until Phase 2+3), `IdkypUsage` + `IdkypDecision` Prisma models with RLS deny-all migration, Header icon nav entry, `GOOGLE_PLACES_API_KEY` documented as optional. `lib/passkeys/` added to inventory. `not_implemented` + `service_unavailable` ErrorCodes added.
- **1.0.1** — Add ink-400 color token (#756e68) for WCAG AA contrast compliance (4.70:1 on sand-50). Set up changelog system.
- **1.0.0** — Production baseline. Payment methods, estimated expenses, shareable cards, free receipt scanning, settlement acknowledgements, accessibility audit (score 100).

## Maintenance

This file is checked by `scripts/check-claude-md.sh`. Run it after major changes to detect stale counts or missing entries. See `.claude/rules/maintenance.md` for update guidelines.
