# CME Pakistan — Supabase + R2 Connection Steps

Written 18 Dec 2026 night because Faizan asked the right question:
what exactly goes into Supabase, how does R2 connect, and what proves
the connection actually works? Nothing here needs a secret in chat.
Faizan pastes real values only into `.env.local` on his laptop and
into Vercel environment settings. Claude never asks for them in chat
and never commits them.

## Account state (18 Dec 2026 night)

- GitHub `cme-developer-420`: done.
- Vercel setup: done.
- Supabase project `cme-pakistan`: created, Singapore, Free, Healthy.
  No tables yet — tables are BUILD-ORDER Step 2, from ARCHITECTURE.md
  section 3. An empty Supabase project right now is expected, not a
  missing decision.
- Cloudflare / R2 activation: Faizan reported the Cloudflare work done
  on 18 Dec 2026 night. Whether a bucket and API token already exist
  is unconfirmed — check first at Step 4, do not create duplicates.

## Supabase connection (BUILD-ORDER Step 2)

1. In the Supabase dashboard open project `cme-pakistan` →
   Project Settings → API. Copy into `.env.local`:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` public key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server-only,
     never `NEXT_PUBLIC_*`, never in browser code)
2. Database password stays with Faizan. It is only needed to link the
   Supabase CLI (`supabase link --project-ref <ref>`) or for direct
   Postgres access. The app itself connects with the URL + keys above.
3. Schema is applied as SQL migrations in `supabase/migrations/`
   (ARCHITECTURE.md section 3 is the table list — identity/plans,
   curriculum, content, activity, AI, audit). Apply with
   `supabase db push` after linking, or paste each migration into the
   dashboard SQL Editor in order. Enable the `pgvector` extension in
   the first migration (`create extension if not exists vector;`).
4. Auth: direct email signup, email-sending service deferred. Until an
   SMTP service is wired, turn OFF "Confirm email" in
   Authentication → Providers → Email, otherwise new students cannot
   log in after signup. Turn it back on only when SMTP is live.
5. Proof it works (Step 2 acceptance, all must pass):
   - Migrations apply cleanly to the project; table list in the
     dashboard matches ARCHITECTURE.md section 3.
   - RLS is ON for every table (dashboard shows RLS enabled, no
     "unrestricted" warnings).
   - A test query with the anon key reads nothing private; a free
     test student reads only the free-preview set; `mcq_options`
     correctness/explanations are not selectable before submission.
   - One test signup creates a `profiles` row with Name, email,
     WhatsApp, college, university, year.

## Cloudflare R2 connection (BUILD-ORDER Step 4)

R2 is S3-compatible storage. The website talks to it from the server
only, with an access key pair — there is no "connect button" between
Cloudflare and Supabase; the link between them is our own code:
admin uploads a PDF → file goes to R2 → a row in Supabase `notes`
stores the R2 key → student opens the note → server checks the plan
in Supabase → server issues a short-lived presigned R2 URL → viewer
shows the PDF. Delete in admin removes the Supabase row (hide first)
and purges the R2 object after the grace period.

1. Cloudflare dashboard → R2 → check for an existing bucket first.
   If none, create one private bucket, suggested name
   `cme-pakistan-files`. Never enable public access / r2.dev URL.
2. R2 → Manage R2 API Tokens → create token with
   **Object Read & Write** permission, scoped to that bucket only.
   Copy into `.env.local` (server-only):
   - Access Key ID → `R2_ACCESS_KEY_ID`
   - Secret Access Key → `R2_SECRET_ACCESS_KEY`
   - Account ID (shown on the R2 overview page) → `R2_ACCOUNT_ID`
   - Bucket name → `R2_BUCKET`
   - Endpoint → `R2_ENDPOINT` =
     `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`
3. Code uses an S3 client (e.g. `@aws-sdk/client-s3` +
   `@aws-sdk/s3-request-presigner`) with region `auto`, the endpoint
   above, and presigned GET URLs that expire in minutes. Uploads go
   through the server (or presigned PUT issued by the server after an
   admin role check) — the browser never holds R2 keys.
4. Set a Cloudflare billing alert (about $1) so usage beyond the free
   tier is never a surprise. Expected bill inside the free tier: $0.
5. Proof it works (Step 4 acceptance, all must pass):
   - Admin uploads one test lecture-note PDF; the object appears in
     the R2 bucket and a `notes` row with its R2 key appears in
     Supabase.
   - A paid test student opens it in the in-site viewer; a free test
     student is refused before any presigned URL is issued.
   - The presigned URL stops working after expiry; the bucket URL
     without a signature returns an error.
   - Deleting the test note hides it from students immediately and
     purges the R2 object after the grace period (test with a short
     grace value), leaving no orphan file.
   - Remove all test content afterwards.

## If a connection fails

Stop at that step and report the exact error. Do not build student
screens on top of an unproven connection, and do not substitute
another database or storage service — the stack is locked
(ARCHITECTURE.md section 1).
