# Isolated AffluentAccelerators API preview

Preview-only: no live payment provider, mailer, WhatsApp sender, Google Sheet or Calendar integration. Synthetic contracts and local Paystack-shaped verification only.

Website Vercel overlay: copy src/, api/index.ts, migrations/, package.json (merge if exists), tsconfig.json, README/API contract. Keep existing static output allowlist. Standalone Vercel Node Web handler. Add rewrite source /api/v1/:path* destination /api/index?__affluent_route=:path* to existing vercel.json; preserve static routes and headers. Do not copy node_modules, test fixtures or secrets into static output.

Preview-only environment:
- APP_MODE=preview; VERCEL_ENV=preview mandatory if Vercel.
- DATABASE_URL isolated preview branch pooled connection with restricted runtime role; never frontend.
- PREVIEW_DB_HOST exact pooled hostname; PREVIEW_PROJECT_ID exact dedicated Neon project ID.
- NEON_AUTH_BASE_URL exact preview Managed Better Auth URL; OWNER_EMAIL verified owner email; optional OWNER_SUB after first sign-in. JWT verifies issuer/aud origin, EdDSA, expiration, role authenticated, verified email.
- ALLOWED_ORIGINS comma-separated exact HTTPS OS and website preview origins.
- PREVIEW_RATE_SALT high-entropy random secret.
- PAYSTACK_SIMULATOR_SECRET optional random secret for local simulation only, not Paystack key.

Migrate separately with dedicated empty preview DB, DDL role, exact host/project: npm run migrate. Vercel runtime never migrates. Database marker SELECT-only runtime privilege. Runtime role USAGE public, SELECT on preview_environment, SELECT/INSERT/UPDATE on application tables where needed, DELETE only rate_limits, no DDL/CREATE. No grants to anonymous/authenticated Data API roles. Never production branch.

Local verification npm run typecheck / npm test; PGlite and injected fake verifier, no runtime bypass. Example-domain contacts and reserved fictional numbers only. No real details or client files.

Known boundaries: no external scheduling/reminder delivery, Google calendar sync, receipt emails; scheduled content activates on relevant HTTP read or explicit authenticated activation; no inventory/shipping/fulfillment; no historical customer submission/registration import yet. Production requires separate approval and auth, provider and migration verification.
