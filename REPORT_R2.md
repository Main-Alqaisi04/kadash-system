# Round 2 report (branch `v3-round-2`)

Mid-round the owner cancelled part of the plan. Status per item of `CHANGES_R2.md`:

| Item | What | Status |
|---|---|---|
| Step 1 | Safe cleanup (project 3.2 GB → ~0.94 GB, lint 0 warnings) | **Done** |
| 1 | Several roles per person (union of permissions and menus) | **Done** (0084) |
| 2 | Several direct managers; any of them can evaluate | **Done** (0085) |
| 3 | Several departments, projects chosen freely | **Done** (0085) |
| 4 | Easier add; drag onto a manager; phone «نقل إلى» | **Done** |
| 5 | Existing users migrate with nothing lost | **Done**: 23 users compared before / after, 0 differences |
| 6 | Self-registration + «طلبات التسجيل» + tile | **Done / kept** (0086-0088) |
| 7 | Clearance (براءة ذمة): move all custody, then deactivate; printable sheet | **Done / kept** (0089) |
| 8 | Admin lock after 5 wrong tries (others 10), admin unlocks | **Done / kept** (0090) |
| 9 | Email code on a new device for admins | **Done, switched OFF** (0090): needs your keys |
| 10, 11 (a-g), 12, 13 | Stocktake, import review, custody-files permission, project custody, template/export in company layout, groups, snag list, technician material request | **Cancelled by owner** (nothing built) |
| 14, 15, 16 | Evaluation schedule, unusual-activity alerts, automatic employee score | **Cancelled by owner** |
| 17 | Voice note | **Cancelled by owner** (no migration 0097) |
| 18 | No-internet handling | **Cancelled by owner** (no migration 0098) |
| 19 | Optional Google Maps location link in the customer forms | **Done** (0091) |
| 20 | Project «أخرى» with free name / address; «خارج المشاريع» for the admin | **Done** |
| 21 | New projects appear automatically, closed ones hidden | **Done** (was already true; tested) |
| 22 | Choose forms per link / QR (general, per project, per apartment) + new «طلب تصميم» form, list, tile, export | **Done** |

Migrations added: 0084-0092 (0092 = review fix, design manager sees requests by role, not by `customers.view`).

## Decisions (details in PROGRESS.md)
- Main role = highest kind, then role order; old direct writes to `users.role_id` still mean "one role".
- Pending registrations are banned at the auth service; their password is checked against a salted scrypt hash (`registration_secrets`) so the right message shows. Wrong guesses count toward the lock. 5 requests/hour per address.
- Admin password ≥ 8 characters; normal users: no rules (passwords outside 8-72 bytes are mapped by SHA-256 before reaching the auth service).
- The email code is checked after the password on a throwaway client; an admin without a saved email is refused from a new device (never waved through); the switch can only be turned on after a successful test mail and when every active admin has an email. Wrong codes count toward the lock.
- Existing portal links and stickers keep «صيانة + تقييم». The apartment number is optional for «أخرى».
- Photo uploads from the portal accept only JPG/PNG/WebP/GIF/HEIC and store that type (no SVG).

## Reviews
- code-review (medium) and security review findings: fixed the design-manager permission, the admin-without-email bypass, code guesses not counting toward the lock, the image type allow-list, and the repeated `place()` call. Acknowledged, not changed: the global 60 registrations/hour cap (kept as a flood guard), no minimum length for normal passwords (owner decision), a user promoted to admin later keeps an old short password until it is reset, design photos share the private `ticket-photos` bucket (only the service key signs URLs; no storage policy lets staff read it directly).

## Needs your keys
- `RESEND_API_KEY` and `MAIL_FROM` (Resend) in `.env.local` and Vercel, then Settings ← الأمان: save your email, «إرسال رسالة تجربة», then switch on. Until then the system works exactly as before.
- Turnstile keys (optional) harden the public registration and portal forms.

## Short phone test list
1. Open the login page: «تسجيل موظف جديد» → register with an Arabic username and a 1-character password → try to log in: «بانتظار موافقة».
2. Admin: «طلبات التسجيل» → approve with a role, manager, department → the person logs in.
3. Users: give one person two roles and two managers; open the tree, use «نقل إلى».
4. Try to stop an account that holds custody: «براءة الذمة» tab → «نقل كل العهدة» → stop the account; print the sheet.
5. Enter a wrong password 5 times on an admin account: locked 15 minutes; «فتح القفل» from the profile.
6. Customer portal: link opens a form directly when it offers one form; pick «أخرى», paste a Maps link, send a maintenance request; the technician's map button opens your link.
7. «رابط البوابة»: tick «طلب تصميم», regenerate / save; send a design request; admin «طلبات التصميم»: بدء العمل ← تم الإنجاز; export.
8. QR page of a project: choose the forms for all stickers; scan one.

## Tests
All e2e suites (phase1-C, v3r1, r2-users, r2-register, r2-security, r2-portal) and `npm run rls:check` were run one after another at the end; see the result line below.

**Result (17 Dec, final run):** phase1, 2, 3, 45, 6, 7, 89, A, B, C, v3r1, r2-users, r2-register, r2-security, r2-portal all pass, and `npm run rls:check` passes. (phase1 failed once in the full chain on a driver login right after other suites' heavy sign-in traffic, and passed on its own re-run; the phase1 admin-menu expectation was updated for the new «طلبات التصميم» entry.) Typecheck, lint (0 warnings) and build are clean. The database is at clean defaults (demo seed), `npm start` runs on :3000.
