# Deploy + pilot checklist — CME Pakistan Phase 1

Variable NAMES only. Real values go into `.env.local` (local) and Vercel →
Project → Settings → Environment Variables (production) by Faizan. Never in
git, docs or chat.

## 1. Database (Supabase)

1. Run every file in `supabase/migrations/` in order (0001 → 0024) in the
   Supabase SQL editor. 0018 (embedding size 1536 + vector index) must run
   BEFORE the EMBEDDINGS_* settings are filled. Live status 19 Dec 2026:
   0001–0019 applied (0019 promo codes + admin student list / CSV, confirmed run by Faizan 22 Dec 2026).
   0023 must run BEFORE the website version of 24 Dec 2026 (content system) goes live;
   0024 (a superadmin publishes own work) before the version after it.
2. Auth → Providers → Email: **Confirm email OFF** (direct signup; email
   service deferred).
3. Auth → Rate Limits: sign-in/sign-up calls reach Supabase from Vercel's
   servers, so Supabase's per-IP limits see a few shared IPs. Raise
   "sign-ups and sign-ins" so a class signing up together is not blocked;
   the app adds its own per-email login limit and per-IP signup limit
   (`RATE_LIMITS` in `lib/auth/session.ts`).
4. After the test round: `node scripts/live-seed.mjs down` removes all TEST
   content and test accounts (see section 5).
5. Plan: the free database is 500 MB. Measured ≈ 284 bytes per MCQ attempt
   including indexes (`node scripts/db-proof.mjs --load`), so ~490 MB/month
   if 1,200 students each answer 50 MCQs a day. Fine for the pilot; move to
   Supabase Pro (8 GB, daily backups) before ~1,000 active students.

## 2. Files (Cloudflare R2)

- Bucket stays private. CORS rule: allow `GET` + `HEAD` with header `range`
  from `http://localhost:3000` **and** the production origin(s)
  (`https://<domain>` and the `*.vercel.app` URL) — without the production
  origin the notes viewer shows "could not load".

## 3. Vercel environment variables (Production + Preview)

| Name | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | server-only |
| `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | server-only keys |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | the three AI settings (below) |
| `CRON_SECRET` | any long random string; Vercel Cron sends it |
| `NEXT_PUBLIC_SITE_URL` | set when the domain is attached |
| `NEXT_PUBLIC_CME_CONTACT_NUMBER` | Talk to a real person (or set it in Admin → Settings) |
| `EMBEDDINGS_API_KEY`, `EMBEDDINGS_BASE_URL`, `EMBEDDINGS_MODEL` | OpenAI: same key as `AI_API_KEY`, `https://api.openai.com/v1`, `text-embedding-3-small` (1536 numbers per passage = the 0018 column size). Empty = keyword retrieval only |
| `SMTP_*`, `EMAIL_FROM` | deferred — leave empty |

AI — GPT Luna via OpenAI direct (decided by Faizan, 19 Dec 2026):
- `AI_BASE_URL` = `https://api.openai.com/v1`
- `AI_MODEL` = `gpt-6-luna`
- `AI_API_KEY` = an OpenAI API key (OpenAI dashboard → API keys); set a
  monthly budget limit on the OpenAI project.
- Requests use reasoning effort `low` and a token ceiling; answers are
  short by prompt (150-word normal cap). OpenAI's published price for
  `gpt-6-luna`: $0.10 per 1M input tokens, $0.50 per 1M output tokens.
- If OpenAI refuses (rate limit / quota / billing), students see "The AI
  tutor has reached its capacity for now… this question was not counted"
  and Admin Home shows AI: Problem.
- Switching model/provider = change only these three, clear the AI cache,
  re-run `node scripts/ai-test-pack.mjs`.

## 4. Deploy

1. Push to GitHub; Vercel builds `next build`.
2. `vercel.json` schedules `/api/cron/cleanup` daily at 21:00 UTC (02:00
   Pakistan): screenshot/note purges, AI passage self-heal, log pruning,
   reminder count. A failed run shows "Clean-up problems" on Admin Home.
3. Make the first admin: sign up normally, then
   `node scripts/make-admin.mjs <email> superadmin` (locally, with
   `.env.local` pointing at production), sign in at `/admin` and set up MFA.
   Further team roles: Admin → Settings.
4. Admin → Settings: bank + Easypaisa details and the contact number.
   Screenshot retention uses the `payment_screenshot_retention_days` site
   setting (default 30 days, to-confirm).
5. Admin Home → "Is everything connected?" shows Database, File storage
   (R2) and AI. `/api/health` is a plain up-check.

## 5. Pilot checklist

- [ ] Migrations 0001–0019 applied; Confirm email OFF; auth rate limits raised.
- [ ] No `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` / `WORKERS_AI_MODEL` in `.env.local` or Vercel (Workers AI dropped; R2 uses `R2_*`); the unused Workers AI token revoked in Cloudflare.
- [ ] R2 CORS includes the production origin; a lecture note opens on a phone.
- [ ] Three AI settings + three EMBEDDINGS settings set in Vercel; Admin Home → Run clean-up now gives existing passages their embeddings; one real question answered with a source.
- [ ] Admin MFA set for every team admin; author and reviewer are different people (a superadmin may do both).
- [ ] Bank + Easypaisa details and the contact number entered in Admin → Settings.
- [ ] Free preview set (10 MCQs + 2 notes) in Admin → Content → Free preview.
- [ ] Real 1st-year content uploaded and published through Check & Publish.
- [ ] Test payment: submit → verify → plan active → reject path seen.
- [ ] TEST data removed: `node scripts/live-seed.mjs down`; leftover
      `cme.live.*` / `cme.test.*` accounts deleted in Supabase → Auth.
- [ ] Team-as-students round: each member signs up on laptop + phone and
      reports mistakes through the "Report" button on any MCQ.
- [ ] Deferred items decided before public announcement: email service
      (verification + expiry reminders), backup location + restore test,
      error service (Sentry), domain attach.

## Password reset ("Forgot password?")
- Supabase → Authentication → URL Configuration → **Redirect URLs** must contain `https://<live domain>/auth/confirm` (and `http://localhost:3000/auth/confirm` for local work). Without it the emailed link opens the site root; the site still finishes the reset from there when the link carries a code.
- The email is sent by Supabase with whatever sender is set under Authentication → Emails → SMTP. Supabase's own sender only reaches team addresses and is limited to 2 emails an hour, so students need a custom SMTP sender there.
- After setup, request one reset for a real inbox and open the link: this is the one step no script can prove.
