# DEPLOY_STEPS.md: from this repository to a live system

Nothing here is pushed for you. Run the steps in order. Never paste a secret into chat, a commit, or a file that is tracked by git.

## 0. What you need
- A new **Supabase** project (production). A **Vercel** account connected to the GitHub repo `Main-Alqaisi04/kadash-system`. A domain or sub-domain (for example `ops.company.com`).
- Node.js on your computer (the project already runs there).

## 1. Push the code (you do this)
```
git push origin main
git push origin v3-r2
```

## 2. Supabase: prepare the new project
1. **Database → Extensions**: enable **pg_cron** and **pg_net**. (`pgcrypto` is enabled by the migrations themselves.) Do this BEFORE step 4, or migration 0019 fails.
2. **Authentication → Providers → Email**: turn **OFF** "Enable email signups" (the app registers people through its own server action) and keep "Confirm email" off. Do not enable any other provider.
3. **Authentication → URL Configuration**: Site URL = your final address (`https://ops.company.com`).
4. **Project Settings → API**: copy the project URL, the publishable key and the secret (service-role) key.
5. **Project Settings → Database → Connection string**: copy the **Session pooler** string (port 5432). Replace `[YOUR-PASSWORD]` with the database password.

## 3. Apply the database (from your computer, PowerShell)
```powershell
$env:DATABASE_URL = "postgresql://postgres.<ref>:<password>@aws-...pooler.supabase.com:5432/postgres"
npm run db:apply -- --dry-run     # optional: lists the migrations it will apply
npm run db:apply                  # applies 0001 ... 0093 in order (re-running is safe)
Remove-Item Env:DATABASE_URL
```
The connection string is read from the shell only and is never printed or saved.

## 4. Create the first real admin (do NOT run `npm run seed` on production: it creates demo accounts with a known password)
```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = "https://<ref>.supabase.co"
$env:SUPABASE_SECRET_KEY = "<secret key>"
$env:ADMIN_USERNAME = "<your username>"
$env:ADMIN_PASSWORD = "<8+ characters>"
$env:ADMIN_NAME = "<your full name>"
npm run create-admin
Remove-Item Env:SUPABASE_SECRET_KEY, Env:ADMIN_PASSWORD
```
(If you want demo data on a TEST project instead, `npm run seed` works with the same two Supabase variables set in the shell.)

## 5. Vercel: create the project
Import the repo, framework Next.js, defaults. Under **Settings → Environment Variables** (Production) add:

| Variable | Kind | Value |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | publishable key |
| `SUPABASE_SECRET_KEY` | **secret** (server only) | service-role key |
| `NEXT_PUBLIC_APP_URL` | public | `https://ops.company.com` (no trailing slash) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | public | from `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | **secret** | same command |
| `VAPID_SUBJECT` | server | `mailto:you@company.com` |
| `RESEND_API_KEY`, `MAIL_FROM` | **secret** / server | optional: admin code on a new device |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | server / **secret** | optional: bot check on public forms |
| `AI_API_KEY` | **secret** | optional, only if you switch the AI feature on |

Do **not** add `DATABASE_URL` or `SUPABASE_DB_URL` to Vercel (they are for your computer only). Anything named `NEXT_PUBLIC_*` is visible in the browser by design; never put a secret under that prefix. Deploy.

## 6. Domain
Vercel → Domains: add `ops.company.com`, create the DNS record Vercel shows, wait for the green check. Then make sure `NEXT_PUBLIC_APP_URL` and Supabase Site URL use exactly that address, and redeploy once.

## 7. Tell the database where the app is (push notifications)
In Supabase → **SQL Editor** run once:
```sql
update public.settings set value = '{"url": "https://ops.company.com"}'::jsonb where key = 'push';
```

## 8. First sign-in and checks
1. Open the site, sign in with the admin from step 4.
2. Settings → عام: company name; الهوية: system name and logo.
3. Users: add people (or let them use «تسجيل موظف جديد» and approve them from «طلبات التسجيل»).
4. Customers → رابط البوابة: generate the public link, tick the forms it should offer; print QR stickers from each project's page (they use `NEXT_PUBLIC_APP_URL`).
5. Install on a phone ("Add to Home Screen") and test push from Account.
6. Optional: Settings → الأمان: save your email, send the test mail, switch on the new-device code (needs `RESEND_API_KEY` and `MAIL_FROM`).
7. Check Supabase → Database → Cron: jobs `sla-check` (every 15 min) and `retention-cleanup` (daily) exist.

## 9. Import the company custody file
Opening balance screen → import `custody_sample`-style Excel (keep the real file off git; `data/` and `*.xlsx` are ignored).

## Safety notes
- Backups: Supabase → Database → Backups (enable daily backups / PITR on a paid plan).
- Login lock counts failed tries per **username** (admins 5, others 10, 15 minutes), never per IP, so people on the same office network cannot lock each other out. Registration allows 30/hour per address; the customer portal limit is per device.
- Rotate the secret key if it is ever pasted somewhere it should not be (Supabase → API → regenerate) and update Vercel.
