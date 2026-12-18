# Shawarma Family — platform

Monorepo: `apps/api` (NestJS 10 + Prisma 5 + PostgreSQL), `apps/web` (Next.js 14 storefront and admin, Arabic/English, RTL/LTR, light/dark), `packages/shared` (JOD money and pricing rules).

## Status

Verified means it was run in the build sandbox. Everything else is written but **unverified**: it has not been compiled against a generated Prisma client, migrated, or run against a live database.

| Area | State |
| --- | --- |
| Monorepo, `docker-compose.yml`, `.env.example`, brand logo | Written and verified (repo structure) |
| Pricing, coupons, min order, selections (`packages/shared`) | Verified: 12 tests pass (`npm test -w packages/shared`) |
| API unit tests: pure helpers, pricing, admin order state machine (in-memory fake), refresh-token rotation and race (in-memory fake) | Verified: passing (`cd apps/api && npx jest`). These are logic tests, **not database tests**. |
| API HTTP integration: validation, error shape, 401/403, login cookie, profile route (fake Prisma) | Verified: passing (`test/http.integration.spec.ts`). Checks the HTTP contract, not SQL. |
| API boot test: the full `AppModule` resolves its dependency graph with a stub Prisma | Verified: passing (`test/app-boot.spec.ts`). |
| Prisma schema (`apps/api/prisma/schema.prisma`) | Written; **not validated or migrated** (blocked, see below) |
| API modules: auth, customers, products, categories, customizations, cart, orders, notifications, realtime, settings, offers/coupons, analytics, uploads, seed | Written; **not compiled against Prisma types** (79 type errors remain, almost all from the missing generated client). Not run. |
| Socket.IO gateway, Cloudinary uploads, Swagger | Written; **not tested live** |
| Storefront: home, menu, product, cart, checkout, success, track, account, offers, about, contact | Written; `tsc --noEmit` and `next build` pass (25 routes). **Not exercised against a running API.** |
| Admin: dashboard, orders, products, categories, customizations, offers and coupons, customers, settings, notifications | Written; same status as storefront |
| Web tests: dictionary parity, money formatting, checkout gate, fils conversion | Verified: 19 tests in 3 files pass (`npm test -w apps/web`) |
| Image upload validation: JPEG/PNG/WebP content is checked from the file's leading bytes, not only the client's mimetype | Verified: unit tests pass (`apps/api/src/modules/uploads/__tests__`). The Cloudinary call itself is **not tested live**. |
| Frontend tests for cart, checkout validation, language and theme switching | **Not written** |
| Database-backed tests: order creation under concurrency, coupon usage limits, unique constraints, migrations, seed | **Not run**: they need PostgreSQL and generated Prisma types |
| Testimonials section | **Not implemented**: there is no data model for it |
| `sitemap.ts` (products from the live API, static fallback), `robots.ts`, `not-found.tsx`, `error.tsx` | Written; `next build` passes (25 routes). Sitemap product entries need the API running. |

## Fixed during the latest review

- `JwtModule` was only imported by `AuthModule` and `OrdersModule`, but guards such as `JwtAuthGuard` are used by many controllers. The app would have failed at startup with an unresolved `JwtService`. It is now provided once, globally, by `AppJwtModule`. The boot test covers this.
- Refresh-token rotation is now conditional on the presented token's stored hash, so two concurrent requests with the same token cannot both succeed.
- Added indexes on `Cart.userId` and `OrderItem.productId`.

## Verified in the latest session (environment: local PostgreSQL 16, Chrome, no Prisma engines)

- **PostgreSQL 16:** running locally. Role `shawarma` and database `shawarma` exist (password is the placeholder from `.env`; change it before any real deployment). Login was verified with `psql`.
- **Prisma:** still blocked. `prisma generate` (with and without `--no-engine`) fails with HTTP 403 from `binaries.prisma.sh`. Because of that, the client is not generated, `migrate` and `seed` have not run, and the 79 TypeScript errors in `apps/api` remain. The API has not been started against the database.
- **Storefront in a real browser** (production build, `next start`, Chrome): 192 checks pass across Arabic/English, light/dark, desktop (1280px) and mobile (390px) on the home, menu, cart, offers, track and admin login pages. The checks cover direction, theme class, horizontal overflow and page errors. The toggles work and persist after reload. With the API down, the menu shows a retry error state.
- Run it with: `BASE_URL=http://localhost:3100 node apps/web/e2e/ui-smoke.mjs` after `next start`. It needs `puppeteer-core` and a Chrome binary (see the header of the script).
- Console errors caused by the sandbox (blocked Google Fonts, API not running) are filtered out by the script. They are not product bugs.

## Not yet verified

- Order creation, status changes, login and admin permissions against a live API and database.
- Admin dashboard actions (products, prices, categories, offers) against a live API.
- Socket.IO notifications, Cloudinary uploads, and database-backed integration tests.

## Review pass (latest)

Fixed and verified in the browser or by tests:
- **Price bug:** the add-to-cart button showed fils as JOD (for example `2500.000 JOD` for 2.500). It now uses an integer-only conversion, with regression tests.
- **Minimum order enforced in the UI:** a cart below the minimum can no longer proceed to checkout. The cart page and drawer show the amount still needed. One shared rule (`lib/checkout-gate.ts`) covers both, with unit tests. The server enforces the same minimum.
- **Buttons inside links:** checkout and other calls to action were `<Link><Button/></Link>`. They are now `LinkButton`, which renders a real link, or a non-interactive `aria-disabled` element when disabled, so a disabled checkout cannot navigate.
- **Admin product form:** the price error now shows a specific message. The discount must be below the base price, checked in the form as well as on the server.
- **Admin dashboard:** the sales chart bars were flat (percentage heights inside an auto-height parent). Revenue values no longer truncate.
- **Admin search fields:** icons are now aligned with their inputs.
- **Product placeholder:** the text placeholder that overflowed small thumbnails is now the restaurant logo on a brand gradient.
- **Favicon, apple icon, web app manifest:** added from the brand logo. Previously `/favicon.ico` returned 404.
- **Tracking page:** shows the order type and total.
- **Security:** Swagger is disabled in production unless `ENABLE_API_DOCS=true`. `TRUST_PROXY` lets rate limits see client addresses behind a proxy.
- **Query retries:** reduced to one, so the menu's error state appears in seconds, not after about 15 seconds.

Browser checks (production build, Chrome, 390px and 1280px): 192 layout and direction checks pass, and the cart, product, tracking and admin screens were captured and reviewed. These checks used a **UI-only fixture server** with fixed sample JSON on port 4000. It is not part of the repository and is not a test of the real API or the database.

Still not verified against the real API and database: order creation and status changes, login and role enforcement end to end, admin create/edit/delete flows, uploads, and Socket.IO.

## Containers (written, not built here)

- `apps/api/Dockerfile` and `apps/web/Dockerfile` are multi-stage, build from the repository root, and run as the non-root `node` user. The API container applies committed migrations with `prisma migrate deploy` before starting. Never run `migrate dev` in production.
- `docker-compose.yml` starts PostgreSQL by default. The API and web containers sit behind the `full` profile: `docker compose --profile full up --build`.
- Compose has no default passwords. `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` and the `NEXT_PUBLIC_*` URLs must be set in `.env`, or Compose refuses to start.
- **Not verified:** Docker is not available in the build sandbox, so no image has been built or started. The API image also needs network access to `binaries.prisma.sh` during `prisma generate`.
- Before any real deployment: replace the `change_me` values in `.env.example` with secrets from your secret store, set `TRUST_PROXY` to your proxy depth, and keep `ENABLE_API_DOCS` unset.

## Blocker: Prisma binaries

Prisma downloads its engine binaries from `binaries.prisma.sh`. In the build sandbox that host returns HTTP 403 from the egress proxy, so these cannot run there:

- `prisma validate`, `prisma generate`, `prisma migrate dev`, the seed run, and therefore any API type-check that depends on generated types.

The sandbox policy was not bypassed. Run the Prisma steps on a machine with access. `-w` is an npm flag, so the Prisma commands go through the workspace scripts:

```bash
npm install                                        # at the repo root
npm run generate -w apps/api                       # prisma generate
npm run migrate -w apps/api                        # applies the committed migrations (prisma migrate deploy)
# Only when prisma/migrations is empty: npm run migrate:dev -w apps/api -- --name init
# Never create a second migration for the same schema: it duplicates the history.
npx tsc --noEmit -p apps/api/tsconfig.json         # expect 0 errors once the client is generated
```

## Architecture

```
apps/api/            NestJS 10 API, global prefix /api/v1
  src/common/        guards (JWT, roles), decorators, filters, Prisma service, JWT module
  src/modules/       auth, customers, products, categories, customizations, cart,
                     pricing, orders, offers (coupons and offers), analytics,
                     notifications, realtime (Socket.IO), settings, uploads
  prisma/            schema.prisma, seed.ts, migrations (applied with npm run migrate)
  test/              HTTP and boot tests (fake Prisma, see Status)
apps/web/            Next.js 14 App Router
  src/app/(store)/   storefront routes
  src/app/(admin)/   admin dashboard routes (/admin/*)
  src/lib/api.ts     the single API client: Bearer token in memory, one refresh on 401
  src/i18n/          Arabic and English dictionaries (parity tested)
packages/shared/     JOD money in integer fils, pricing rules shared by the API and the web app
scripts/live-check.mjs  end-to-end checks against a running API and real database
```

Swagger (API documentation) is at `http://localhost:4000/api/docs`. It is served in development, or in production only with `ENABLE_API_DOCS=true`.

## Environment variables

All variables are listed with safe placeholders in `.env.example`. Copy it to `.env` at the repo root, and create `apps/api/.env` with `DATABASE_URL` (the API and the seed read them).

- Database: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`
- API: `PORT`, `WEB_ORIGIN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (32+ characters each), `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS`, `ENABLE_API_DOCS`, `TRUST_PROXY`, `RESTAURANT_TZ_OFFSET_HOURS`
- Seed: `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` (12+ characters, not starting with `replace_`), `SEED_SAMPLE_DATA`
- Cloudinary: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Uploads return `503 UPLOADS_NOT_CONFIGURED` until these are set.
- Web: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`, `NEXT_PUBLIC_SITE_URL`. These are visible in the browser, so they must never hold secrets.

## Windows setup (PowerShell)

Requirements: Node.js 20.12 or newer (22 LTS works), and PostgreSQL 16 or Docker Desktop.

```powershell
# 1. Database (choose one)
docker compose up -d db                 # Docker Desktop, after POSTGRES_* are set in .env
# or install PostgreSQL 16 and run in the psql shell:
#   CREATE ROLE shawarma LOGIN PASSWORD '...' CREATEDB;
#   CREATE DATABASE shawarma OWNER shawarma;

# 2. Environment (from the repo root)
Copy-Item .env.example .env             # then edit .env
# apps/api\.env must contain:  DATABASE_URL=postgresql://shawarma:...@localhost:5432/shawarma?schema=public

# 3. Install, generate, migrate, seed
npm install
npm run generate -w apps/api
npm run migrate -w apps/api             # applies prisma/migrations/20261210000833_init (does not create new ones)
npm run db:seed                         # sample data: $env:SEED_SAMPLE_DATA="true"; npm run db:seed

# 4. Checks
npx tsc --noEmit -p apps/api/tsconfig.json
npm test -w apps/api
npm test -w apps/web
npm run build -w apps/web

# 5. Run (two terminals)
npm run dev:api                         # http://localhost:4000/api/v1
npm run dev:web                         # http://localhost:3000
```

## Troubleshooting

- **`Found lockfile missing swc dependencies` / `Failed to patch lockfile`.** The lockfile was regenerated so that `apps/web` resolves `next` to the repository root, where the `@next/swc-*` packages are installed. Next looks for these packages under the path of its own `next` entry. If the warning returns, the lockfile is out of date: run `npm install` at the root, then `npm run dev:web` again. Do not run `npm install --force` and do not edit files under `node_modules`.
- **Prisma `403` from `binaries.prisma.sh`.** The network blocks the engine download. Configure your proxy or use a network that allows the download. Do not disable checksum verification.

## Live end-to-end check

`scripts/live-check.mjs` calls a running API over HTTP and uses the real database. It registers two test customers, creates carts and orders, and creates two coupons, which it deletes at the end. It also turns one product off and back on. The test orders and customers remain in the database. Run it only against a local or test database.

```powershell
$env:ADMIN_EMAIL="the ADMIN_SEED_EMAIL value"
$env:ADMIN_PASSWORD="the ADMIN_SEED_PASSWORD value"
node scripts/live-check.mjs
echo $LASTEXITCODE                      # 0 means every check passed
```

It needs at least one available product with no required options. It prints PASS, FAIL, or SKIP for each check. It has **not been run yet**.

## Known gaps and decisions

- **STAFF role:** not implemented. The roles that exist are `ADMIN` and `CUSTOMER` (seeded rows in the `Role` table). Adding STAFF needs a decision on which endpoints staff may use.
- **No admin UI for role changes:** roles are seeded. The only account action in the admin is suspend/reactivate for customers.
- **Per-IP Socket.IO connection limit:** not implemented. Subscriptions are limited per connection (see Security).
- **Image uploads** check the file's leading bytes, but the Cloudinary upload is not tested live.
- **Cross-tab sync** relies on `localStorage` events. If storage is blocked, another tab may show a signed-in state until its next request fails.
- **Testimonials section:** not implemented (no data model).
- **Browser smoke test** (`apps/web/e2e/ui-smoke.mjs`) was last run before the session changes in this round. It needs a running API and must be rerun.

## Security

- **Authorization is read from the database on every request.** `JwtAuthGuard` verifies the access token, then loads the account. A suspended or deleted account gets `401 SESSION_REVOKED`. The role comes from the database, not from the token, so a demoted user loses access on the next request.
- **Suspension ends sessions immediately.** `PATCH /admin/customers/:id/status` with `{ "isActive": false }` clears the refresh-token hash and writes an `AdminActivityLog` entry. Refresh and login then fail for that account.
- **Policy for suspension:** an admin cannot change their own status (`CANNOT_CHANGE_OWN_STATUS`), and admin accounts cannot be suspended through this endpoint (`ADMIN_ACCOUNT_PROTECTED`). Admin accounts are managed through the seed. STAFF is not implemented, and adding it is a product decision that has not been made.
- **Socket.IO admin room:** a socket joins `admins` only if it presents a valid access token and the database shows an active ADMIN. The socket is disconnected when the token expires (`TOKEN_EXPIRED`), and the account is re-read every 60 seconds (`SESSION_REVOKED`). A socket with an invalid token is disconnected (`TOKEN_INVALID`).
- **Socket.IO reconnects use the current token.** The client passes the token through an auth callback, so each reconnect sends the latest one. After a server-side disconnect, the client renews the session before reconnecting.
- **Order subscriptions:** a client proves an order with its number and phone. A malformed number or phone is rejected before the database is queried. A wrong phone and a missing order get the same answer. Each connection may make 10 attempts per minute (`RATE_LIMITED`).
- **Web session:** when the server refuses to renew the session (401 or 403), the in-memory token is dropped and the UI signs the user out. A network failure does not sign the user out. Logout and expiry are sent to other tabs.
- **Uploads:** the file's leading bytes must match the declared JPEG, PNG, or WebP type (`FILE_TYPE`). Files over 5 MB are rejected.
- **Tests for these rules:** `apps/api/src/common/guards/__tests__`, `apps/api/src/modules/realtime/__tests__`, `apps/api/src/modules/customers/__tests__`, `apps/api/src/modules/uploads/__tests__`, and `apps/web/src/lib/api.test.ts`. They use in-memory fakes for the database. They do not prove database behavior, which is covered only by `scripts/live-check.mjs` after Prisma is set up.

## Local setup (summary)

1. `npm install` at the repo root.
2. Start PostgreSQL 16 (`docker compose up -d db`, or a local instance matching `DATABASE_URL`).
3. Copy `.env.example` to `.env`. Set the JWT secrets and the admin seed values.
4. Run the Prisma steps above, then `npm run db:seed`.
5. `npm run dev:api` and `npm run dev:web`.

## Design notes

- Money is stored as `Decimal(10,3)` (JOD, fils precision). Calculations use integer fils in `packages/shared`, so there is no float drift.
- Order items snapshot product and size names, option names, and prices, so past orders stay accurate after menu edits.
- Totals are computed on the server from database values. The client never sends prices.
- Automatic offers apply per line (best eligible). Coupons apply after offers and cannot push the total below zero.
- Payment is cash on delivery or cash on pickup only. No payment gateway is integrated.
- Restaurant contact details are not invented. The footer and contact page show only what is set in Settings.
