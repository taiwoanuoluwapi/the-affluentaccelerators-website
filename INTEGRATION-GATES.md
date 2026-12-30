# Connected preview acceptance gates

User approved full phased preview build 2026-12-30, not production changes.

- Both repo main SHA remain unchanged: website 49fb4b126dd49fb37a6d4436ebee023be28837ab, OS 7f10a5883a97c7a96637bbb3cfb341aef7cd98a1. New branch affluent-connected-preview only; no production alias, DNS, live env or merchant changes.
- Dedicated Neon Free project polished-voice-18798934. Preview branch br-sweet-math-bhrpaegs. Production br-odd-rain-bh40itrl remains empty.
- No real customer records, leads, mail, payments, old Google Sheets APIs, external sends. Use fictional @example.test addresses or explicit synthetic preview fixtures. Suppress indexing and old submission paths; verify preview deployment branch and exact project.
- Neon Auth only on preview; old Supabase project inactive. Verified Google email owner allowlist server-side; never trust browser email claims or local demo flags. No secrets in Git, source, client build, screenshots or logs. Unauthenticated and wrong owner rejected.
- API and OS: published version only; scheduled version checked; unpublish/restore actions audited; idempotent form retry; invalid required fields rejected; stale form version rejected with usable error; explicit consent separate; lead data appears in owner CRM after committed write.
- Events: occurrence-specific registrations; past/closed/capacity errors; duplicate recipient event registration no double count; repeat occurrence separate.
- Booking: exact server slot, timezone, hold/confirmed state, double-booking conflict; calendar integration not claimed unless verified. Reminder/external delivery disabled in preview.
- Orders: server-derived price/quantity, verified test order reference; no real payment initiation/fulfillment; invalid/out of stock product refused; webhook verification/replay safety via synthetic fixture.
- UI: desktop/mobile, 18px body, no overflow, empty/loading/error states, no false success or fabricated KPIs. All website submission confirmations require committed result and reference, not no-cors.
- Data migration dry run with synthetic source IDs only; preserve legacy originals, dedup and consent evidence; real data export/import separately approved.
- Build/test both repositories, integrated same preview API, record exact commit IDs; inspect Vercel deployment target preview, source commit, API health preview/synthetic_only; owner sign-in by user; no production change.
