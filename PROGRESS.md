# PROGRESS

> Resume rule: when told "continue from PROGRESS.md", read this file, then `BUILD_PLAN.md` (checked items + "قرارات أثناء البناء"), then continue with **Next**.

## Status
- **Current phase:** Phase 14 = V3 Round 1 (CHANGES_V3.md; plan in BUILD_PLAN Phase 14 + the plan file in ~/.claude/plans). DONE: 1 docs, 2 defaults/Amman/digits (0027), 3 warehouses (0028, 0029, 0031 hardening), 4 transfer states/shortages/cancel/reverse (0030) + rls-v3r1.mjs. 5 receipt page `/transfers/[id]` (0032-0034; استلام الكل / تعديل / رفض / إلغاء / عكس, SuccessScreen+chime, QtyStepper, `src/lib/image.ts` compress+thumb utility ready, not yet wired to uploads). 6 ItemPicker v3 (tiles الكل/عدة/مواد → group icons → cards with ±/condition, search, recent, kits, basket, optional onNext bar), PersonPicker, kits admin tab in /items, 0035/0036, `getPickerExtras`/`getLastOperation` in src/lib/data/picker.ts (not yet passed by the forms). 7a delivery screen done (`DeliveryFlow`: items → who → summary "رح تسلّم N أصناف لفلان" → ✓; all items, zero greyed; repeat last operation; kits; recent). 7b done: `/warehouse/returns` = استلام بضاعة من شخص (person picker → their custody → tick/qty → confirmed at once; 0037 take_back/person_stock, 0038 people_with_custody). 8 requests done (project → optional floor → shared ItemPicker; scope 'project' with no colour; the request page's «تسليم الطلب» opens /warehouse/issue?request=<id> prefilled, the keeper picks any receiver; linking a delivery marks the request issued; 0039/0040/0041). 9 done: `ToolCheck` («هل تأكدت إذا في عدة تالفة؟» + «بلّغ عن تلف» camera sheet) on the receipt page and delivery summary; ALL photo uploads (incident, receipt shortage, proof, maintenance, portal) compressed on the phone (~300 KB) + thumbnail (`*.thumb.jpg`, src/lib/uploads.ts), maintenance grid shows thumbnails; 0042 review fixes. 10 done: `/shortages` (list, open/closed, Excel, «انوجدت» / «فقدان على…» with PersonPicker via close_shortage; 0043 shortages_list; linked from /reports; dashboard card comes with step G). 11 done: notification cards (0044 shortage category). 12 done: حسابي font عادي/كبير/كبير جداً saved per user (user_prefs.font_size, FontSync) + install-app guide (Android/iPhone SVG steps); 0045 shortages_list also passes can_see_incident. 13 done: login eye icon fixed (LTR field, icon at right with padding), Settings → الهوية (name + logo, admin only, `getBranding` use-cache + updateTag) applied to login, sidebar, tab title, manifest (PNG logo = app icon), portal shell, custody/evaluation PDFs. 14 done (flake root cause: reset-custody deleted every holder incl. the warehouse's; now recreated). 15 done: 0046 indexes, /transfers (in transit, first 50), Realtime dropped on heavy pages (reports list, results, ratings, stock). G done: dashboard = 4 numbers + «بحاجة لإجراء» + quick links + collapsed نبض الشركة (new default only; saved/role layouts kept; «استعادة الافتراضي»). **Round 1 DONE (steps 16-17 included): code-review fixes (0047), old e2e suites updated, scripts/e2e-v3r1.mjs walks the scenario (34 screenshots in scripts/shots/V3-R1/), DB reset to clean defaults, :3000 server stopped. Next: wait for the owner's test of Round 1. Do NOT start Round 2 or 43a.** Old e2e suites still use old UI texts (سليم / فيه ملاحظة) — fix in the regression step. Resume: git status, DB state (restore-defaults), continue the build order.
- (previous) Phase 13 (V2). Batches A, B and C built (e2e-phaseA/B/C pass). **Next:** full regression of all e2e suites + full scenario walkthrough, then the one combined test list.
- **Next:** Phase 13 batch B → C → regression; then Phase 10/12.
- **Checkpoints:** stop after Phase 0, 1, 1.5, 2, 3 (all done). Phases 4+5 and 6+11 were built together on request.
- **Rule for every later phase:** fill that phase's dashboard card with real numbers + Realtime (BUILD_PLAN Phase 1.5, decisions 53–54).

## Done
### Phase 0 (setup)
- Next.js 16.5 (App Router, Cache Components on, `src/proxy.ts` instead of middleware), TypeScript, Tailwind v4, shadcn/ui (radix, RTL).
- RTL + IBM Plex Sans Arabic (400/500/700), DESIGN.md color tokens light/dark in `src/app/globals.css`, 16px base, Western digits (`src/lib/format.ts`).
- Components resized to DESIGN.md: buttons 48px mobile / 40px desktop with variants `default` (navy), `success`, `danger`, `orange`, `outline`, `secondary`.
- Supabase clients: `src/lib/supabase/{client,server,admin,proxy}.ts`; the session is refreshed in `src/proxy.ts`.
- Shell: `src/components/shell/*`: right sidebar 260px (collapsible), desktop top bar (Ctrl+K search, bell, user), mobile top bar + bottom nav (مهامي، عهدتي، بلاغ سريع، حسابي), offline bar. Screens come from one registry `src/lib/nav.ts` filtered by `allowedScreens`.
- Shared UI: `StatusBadge`, `TaskCard`, `EmptyState`, `ErrorState`, `CardListSkeleton`, `PageHeader`, `ComingSoon`.
- Pages: `/tasks`, `/account` (dark mode + large font), `/login` (UI only), placeholders for later screens, `/ui-preview` (component gallery, remove in Phase 12), `/api/health`.
- PWA: `src/app/manifest.ts`, icons in `public/icons/` (generated by `scripts/gen-icons.mjs`).
- DB pipeline: `npm run db:push` / `npm run db:dry` (Supabase CLI devDependency, `supabase db push --remote=<SUPABASE_DB_URL>`). The script URL-encodes the password, because the password contains `/`. Migration `0001_init.sql` is applied (pgcrypto, pg_cron, `app_meta`).

### Phase 1 (login, admin, permissions)
- Migrations `0002_accounts.sql` (tables, helpers, audit trigger, guards, RLS, RPCs) and `0003_reference_data.sql` (12 roles, 38 permissions, role defaults, settings, 6 departments). Applied.
- Login by username (`username@ops.internal` in Supabase Auth), lockout after 10 failures for 15 min, admin unlock, inactive accounts refused and their open sessions thrown out.
- Screen registry `src/lib/nav.ts` (9 groups, 35 screens); permission matrix section × action in `src/lib/permissions.ts`; user override > role default; admin implicit.
- Pages: `/users` (list, search, filters, bulk edit), `/users/new`, `/users/[id]` (9 tabs + copy settings), `/roles` + `/roles/[id]`, `/settings` (8 tabs), `/audit` (diff + revert), `/account` (own password), `/no-access`; unbuilt screens show ComingSoon behind the screen guard.
- Scripts: `npm run seed` (idempotent), `npm run rls:check` (34 DB checks), `node scripts/e2e-phase1.mjs` (browser click-through, needs a running server; set `BASE_URL`).
- Fix: Radix components are wrapped in an RTL direction provider (switches/tabs were LTR).

### Phase 1.5 (menu placement, dashboard, users by hierarchy)
- Migration `0004_screen_placement.sql`: `placement` (main|more) on `role_screens` / `user_screens`, role defaults, `get_me` returns `role_placement`, `audit_log` added to Realtime. Applied.
- Placement UI: "القائمة | المزيد" beside every screen switch (profile, roles, bulk edit 4-state, copy settings); group menu "نقل المجموعة إلى".
- Shell: sidebar المزيد item + panel of tiles (`src/components/shell/more-panel.tsx`); mobile bottom bar 3 screens + المزيد + حسابي (`bottomBarFor` in `src/lib/nav.ts`).
- Dashboard `/dashboard`: card registry `src/lib/dashboard/cards.ts`, loaders `src/lib/data/dashboard.ts` (only النشاط والحسابات is real now), live updates `src/components/dashboard/live-refresh.tsx`.
- Users: levels view (الإدارة / المدراء / الموظفون) + tree view (`?view=tree`, `src/lib/users-tree.ts`).

### Phase 2 (structure, items, units, opening custody balances)
- Migrations `0005_structure_items.sql` (roles مدير مشروع / مراقب مشروع / حارس, projects → apartments, warehouses, vehicles, external parties, units with aliases, items with item_class, unit_conversions, tools, `company` setting), `0006_custody_ledger.sql` (holders = who + project, transfers, transfer_lines numeric(14,3), opening_imports, `v_stock`, `can_see_holder`, `import_opening`, `reverse_opening`), `0007`/`0008` (name normalization fixes). Applied.
- Pages: `/projects` + `/projects/[id]` (الهيكل / الفريق / المقاولون / العهدة), `/projects/apartments` (+ نماذج الشقق), `/items` (bulk type change, template, Excel import/export, الوحدات tab, "أين توجد"), `/tools`, `/custody` (read-only), `/opening` (admin), settings tabs عام / المستودعات والمركبات / الجهات الخارجية, "المشاريع المرتبطة" + العهدة tab in the user profile.
- Import library `src/lib/import/*` (layout parser, units, validation). PDF "إستلام عهدة" at `/api/pdf/custody?holder|project|import` (`src/lib/pdf/custody-receipt.tsx`, IBM Plex Sans Arabic TTF in `src/assets/fonts`).
- Dashboard cards filled: المشاريع والشقق، المواد والأرصدة، العدة.
- Libraries added: SheetJS (official CDN tarball), `@react-pdf/renderer`.
- Tests: `rls:check` (+20 Phase 2 checks), `scripts/e2e-phase2.mjs` (imports the real file through the page, reverse, re-import, PDF, access), `scripts/check-custody-file.mjs` (parser counts on the file). The e2e helper now waits for React hydration before typing.

### Phase 3 (warehouse, driver, custody handovers)
- Migrations `0009_custody_workflows.sql` (tasks, notifications, private bucket `transfer-photos`, `available_qty`, all workflow functions, `can_see_holder` extended), `0010_drivers_deliver_anywhere.sql`, `0011_transfer_lists.sql` (`recent_transfers`, `custody_move_to`). Applied.
- Screens: مهامي (cards: receive with استلمت كاملاً / جزئياً / رفضت, waiting, open custody with سلّمت لفلان / إرجاع فائض / استهلكت / إنهاء العملية, shortage alerts), استلام بضاعة, تسليم بضاعة, استلام فائض, الأرصدة, عهدتي (actions), عهدة الشقق, نقل العهدة (+ admin correction), الإشعارات.
- Receipt PDF per movement: `/api/pdf/custody?transfer=<id>` (button after every confirmed handover).
- Dashboard: النقل والسائقين، المستودع، العهدة are live.
- Tests: `scripts/lib/rls-phase3.mjs` (52 checks inside `npm run rls:check`), `scripts/e2e-phase3.mjs` (browser, keeper → driver → engineer → manager → admin). Both use their own test items and clean up only those.
- Fix: browser test helper waits for React hydration; note/reason fields have accessible names.

### Phases 4 + 5 (incidents, waste controls, material requests)
- Migrations `0012_incidents.sql` (incidents, `create_incident`, `set_incident_status`, `close_incident`, `respond_transfer` now also opens a shortage/rejected incident, backfill of Phase 3 shortages, bucket `incident-photos`) and `0013_waste_controls.sql` (`consumption_rules`, `material_requests` + lines, `transfers.material_request_id`, `preview_request`, `create_request`, `decide_request`, `issue_request`, `close_request`, `request_numbers`, `copy_rules`, `create_transfer` with `p_request`).
- Screens: /report (quick form, photo per setting), /reports (list, filters) and /reports/[id] (investigate, close with resolution), /rules (admin: add, edit, delete, copy between apartment types), /requests (طلباتي / بانتظار اعتمادي / الكل, new request with live color) and /requests/[id] (approve/reject, issue by keeper, return surplus, close, final report). مهامي has approval cards (one-tap موافقة) and links to reports; the issue page lists approved requests.
- Dashboard: البلاغات live; المشاريع "شقق بتجاوز" real; المواد "طلبات بانتظار الاعتماد".
- Tests: `scripts/lib/rls-phase4.mjs` (in `npm run rls:check`, all pass), `scripts/e2e-phase45.mjs` (browser, all pass, own "فحص45" items). Build, lint, typecheck clean.
- Fix: `.gitignore` `data/` became `/data/` (it was hiding `src/lib/data/` new files; the old ones had been force-added earlier).
- **Test list for you:** see the end of the chat reply.

### Phases 6 + 11 (maintenance and the customer portal)
- Migrations `0014_maintenance_portal.sql` (tickets, events, photos, customer feedback, rating points, portal links and submissions, `transfers.ticket_id`, bucket `ticket-photos`, internal functions, service-role-only `portal_*` functions) and `0015_portal_links_admin.sql` (admin may generate/revoke the link).
- Public portal (no login): `/c/<token>` home with two big options, `/c/<token>/rate` (details → راضٍ/غير راضٍ → one three-face question per screen → notes), `/c/<token>/request` (details, problem type, description, up to 5 photos → big ticket number), `/c/<token>/track` (ticket number + phone), `/f/<ticket token>` (maintenance rating). Protection: honeypot + minimum fill time + daily limit per address/device; Turnstile when its keys are in the environment.
- Internal: `/maintenance` inbox (customers' and internal tickets, internal ticket form), `/maintenance/assign`, `/maintenance/[id]` (assign to maintenance staff or all employees, link the apartment by hand, copy/WhatsApp the rating link, close), `/maintenance/jobs` (technician: 4 steps, before/after photos required, materials from custody), مهامي shows maintenance tasks. Admin pages: `/customers/requests`, `/customers/ratings` (filters, Excel export), `/customers/maintenance-ratings`, `/customers/portal` (generate link, edit rating points).
- Dashboard: الصيانة and الزبائن are live.
- Tests: `scripts/lib/rls-phase6.mjs` (in `npm run rls:check`, all pass), `scripts/e2e-phase6.mjs` (browser, all pass; it switches the real active link off during the run and back on after). Build, lint, typecheck clean.
- **Needs from you later:** Cloudflare Turnstile keys `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` (until then the honeypot + daily limit protect the portal) and the company logo (the portal header shows the company name from الإعدادات → عام).
- The public link is shown once when generated (only its hash is stored): generate it from /customers/portal and copy it then.

### Phase 7 (mutual evaluation)
- Migrations `0016_evaluations.sql` (templates, criteria, cycles, evaluations, stages, locks, RLS, `send_cycle`, `submit_stage`, `close_cycle`, `copy_template`), `0017_evaluation_locks_fix.sql`, `0018_evaluation_cycles_policy.sql`.
- Screens: `/evaluations` (تقييمي), `/evaluations/[id]` (the form for the current stage + all four stages kept), `/evaluations/team`, `/evaluations/forms` (build, approve, copy as draft, send with audience and exclusions), `/evaluations/results` and `/results/[cycleId]` (all stages with colours, Excel, PDF `/api/pdf/evaluation?cycle=`, close cycle). مهامي shows the evaluation task; the التقييم dashboard card is live.
- Tests: `scripts/lib/rls-phase7.mjs` (in `npm run rls:check`, all pass), `scripts/e2e-phase7.mjs` (browser, all pass). Build, lint, typecheck clean. Test data is named `فحص7` and removed.
- Notes: an approved form cannot be edited (copy it); a person with no manager is evaluated by the admin who sent the cycle; admins are only included by name.

### Phases 8 + 9 (notifications, approvals, History, dashboard, فريقي, impersonation)
- Migrations `0019_notifications_history.sql`, `0020_sla_check_fix.sql`. Applied. `_notify` now returns the id and marks urgent ones for push (quiet hours from settings); `sla_check()` runs every 15 min with pg_cron; mandatory close approval (`close_approvals`, `decide_close`); `v_history` + `history_flags`; `resend_notification/task`; `impersonations`.
- Screens: bell with live unread count, /notifications (resend), /history (search, filters, archive, Excel, PDF), /team (فريقي: team tasks, بانتظار اعتمادي, bulk approve, resend), dashboard top 5 numbers + live feed + projects by waste colour, Ctrl+K data search, "الدخول كهذا المستخدم" button on the user profile + red bar, push switch in حسابي.
- Push: `public/sw.js`, `src/lib/push.ts`, `/api/push/send` (public path, sends only what the database marked due). VAPID keys were generated into `.env.local`. **For it to push on a real server:** set `push.url` (settings table key `push`, value {"url": "https://ops.company.com"}) and put the three VAPID variables in Vercel.
- Defaults changed: approvals.ops.incident and .return are `required: false` (turn on in الإعدادات). Decisions 95–102 in BUILD_PLAN.
- Tests: `scripts/lib/rls-phase8.mjs` (in `npm run rls:check`, 328 checks pass), `scripts/e2e-phase89.mjs` (browser, all pass; data "فحص89"). Build, lint, typecheck clean.
- Fix found on the way: Ctrl+K crashed when opened (CommandDialog lacked <Command>); fixed.
- Not done / notes: the settings tabs الاعتماد and الإشعارات already edit approvals and quiet hours; there is no editor yet for `notifications.tz` (default Asia/Riyadh) and `push.url` (set both in the database for now). Material-request approval keeps its own flow. A manager sees History only if the admin gives him the screen admin.history.

### Phase 13 / Batch A (V2): shell, شاشتي, redesigned screens, dashboard customising, settings
- Migrations 0021–0023 (user_prefs, labels, dashboard defaults, get_me v2, warehouse.board). Screens per design-refs: keeper board, driver receive card, technician job card, admin dashboard, engineer board. Screenshots: scripts/shots/A. Test: scripts/e2e-phaseA.mjs.
- Settings: menu manager (drag/↑↓, القائمة/المزيد/مخفي per role/user/self), التسميات tab, help line per tab, number-input overlap fixed. Account: phone/desktop switch.
- Known: rls:check phase 3 fails on the real imported data (decision 109); older e2e scripts still use old UI texts (مهامي, تمت الصيانة, استلمت كاملاً) — updated in the final regression.

### Phase 13 / Batch B (V2): materials, groups, picker, external parties, import, rules
- Migrations 0024–0025: item_groups (+trigger sync with items.category), more units, custody.block_over_balance, transfers.proof_path, create_pending_item / receive_external / approve_item / merge_items / correct_balance.
- ItemPicker everywhere; items page tabs المجموعات + بانتظار المراجعة; stock page: تصحيح + red negative; settings tab العهدة; /rules in plain numbers with item creation; flexible import (flex-mapper) in /opening; proof photo on handover. Test: scripts/e2e-phaseB.mjs.

### Phase 13 / Batch C (V2): notifications, messages, WhatsApp, session, rating exports
- Migration 0026 (notifications.category + Realtime, admin_messages/message_recipients, send_admin_message, mark_message_read). NotificationCenter (live bell, sound, mute), /messages (admin), messages on شاشتي, WhatsAppButton, /api/customers/export, 400-day session cookie. Test: scripts/e2e-phaseC.mjs.

## Commands
| What | Command |
| --- | --- |
| Dev server | `npm run dev` → http://localhost:3000 |
| Build / lint / types | `npm run build` · `npm run lint` · `npm run typecheck` |
| Apply migrations | `npm run db:push` (preview: `npm run db:dry`) |
| Demo data | `npm run seed` (also resets demo accounts to their demo state) |
| DB permission checks | `npm run rls:check` |
| Browser e2e | `BASE_URL=http://localhost:3000 node scripts/e2e-phase1.mjs` (then `npm run seed`) |
| Browser e2e Phase 2 | `BASE_URL=http://localhost:3000 node scripts/e2e-phase2.mjs` (needs `data/custody_sample.xlsx`; resets the ledger at start and end) |
| Browser e2e Phase 3 | `BASE_URL=http://localhost:3000 node scripts/e2e-phase3.mjs` (does NOT reset the ledger; removes only its own test items) |
| Parser check on the file | `node scripts/check-custody-file.mjs` |
| Empty the demo custody ledger (dev only) | `node scripts/reset-custody.mjs --yes` |
| Screenshots (dev helper) | `node scripts/shot.mjs <outDir> 360 780 light /tasks …` (Git Bash: prefix `MSYS_NO_PATHCONV=1`) |

## Demo accounts
All passwords: **`Demo-2026!`** (demo only; removed in Phase 12).

| Username | Name | Role | Manager |
| --- | --- | --- | --- |
| admin | مدير النظام | أدمن | — |
| admin2 | أدمن ثاني | أدمن | — |
| mgr.maint | سامر (صيانة) | مدير صيانة | admin |
| mgr.projects | رامي (مشاريع) | مدير مشاريع | admin |
| mgr.warehouse | خالد (مستودعات) | مدير مستودعات | admin |
| mgr.design | ليلى (تصميم) | مدير تصميم | admin |
| keeper | يوسف | أمين مستودع | mgr.warehouse |
| tools | باسل | موظف عدة | mgr.warehouse |
| driver | أحمد | سائق | mgr.warehouse |
| driver2 | محمود | سائق ثانوي | mgr.warehouse |
| tech | عمر | موظف صيانة | mgr.maint |
| engineer | هاني | مهندس/مشرف | mgr.projects |
| special | نور | موظف بمهام خاصة | mgr.projects |
| pm1 | وائل (مدير مشروع) | مدير مشروع (بركة 23, 25) | mgr.projects |
| pm2 | زياد (مدير مشروع) | مدير مشروع (بركة 24, 26) | mgr.projects |
| eng2 | طارق | مهندس/مشرف (23, 25) | pm1 |
| eng3 | مازن | مهندس/مشرف (26) | pm2 |
| sup1 / sup2 | فادي / جميل (مراقب) | مراقب مشروع (23, 25 / 24, 26) | pm1 / pm2 |
| guard1–guard4 | صالح، عادل، منير، حسن | حارس (23، 24، 25، 26) | pm1 / pm2 |

`engineer` is a member of بركة 24. All names are invented. The custody ledger starts **empty**: the file's items and balances come in through الرصيد الافتتاحي (that is the test).

Overrides for testing: `special` has the extra screen الأرصدة; `keeper` has تصدير in المستودع.

## Open issues / notes
- The database held no imported custody file when Phase 3 was built (0 items, 0 opening imports; every deletion in the audit log is a test cleanup). Import `data/custody_sample.xlsx` from الرصيد الافتتاحي to test with real data.
- Receivers on a handover to a contractor/apartment need a confirmer (supervisor/engineer/project manager) chosen on the form.
- `data/` is git-ignored. `data/custody_sample.xlsx` holds real names: never commit it, never copy names into code.
- The company header on PDFs is empty until the admin fills الإعدادات → عام.
- Item codes come from a sequence, so after test resets they start above ITM-00001 (cosmetic).
- The file has 7 cells with quantity 0 and a unit; 6 are flagged (the 7th has unit "-", treated as blank).
- `next start` logs "Date.now() while prerendering" warnings from the Supabase client in the session loader; pages work. To clean up in a later phase.
- Later needs from the user: Cloudflare Turnstile keys `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` (Phase 11), company logo + subdomain (Phase 12), Vercel account (Phase 12), Supabase Pro for daily backups (Phase 12), optional `AI_API_KEY` (Phase 10).

## Phase 13 regression notes (2026-12-14)
- Passing after the V2 changes: e2e phases 1 (one stale count fixed), 6, 7, A, B, C. Old UI texts in e2e 1/2/3/45/6/7/89 were updated (شاشتي, سليم, new job-card labels, new dashboard KPI labels).
- **e2e-phase2 and e2e-phase3 call `scripts/reset-custody.mjs`**: during the regression the reset deleted every transfer_lines row (then failed on transfers). The demo ledger now has 28 transfers and 0 lines (all balances 0). Re-import data/custody_sample.xlsx from الرصيد الافتتاحي after reversing/ignoring the old import, or run the reset fully, before testing custody. Not repeated without the owner's OK.
- e2e-phase45 and e2e-phase89 assume default settings (approvals off, nothing waiting); the database now has approvals turned ON for return/incident and 21 requests waiting, so a few checks fail for data reasons, not code.
- rls:check phase 3 expects an empty ledger (same cause).

## Phase 13 final regression (2026-12-14, after the owner's go-ahead)
- Custody ledger fully reset (`scripts/reset-custody.mjs` now also detaches incidents/parent links and keeps all 10 units); the old opening import is gone. **The ledger is empty: import the Excel file yourself from الرصيد الافتتاحي.**
- `scripts/restore-defaults.mjs` (new) + `scripts/lib/cleanup.mjs`: every e2e suite now ends (also after a crash) by restoring default approvals/custody settings, deleting leftover test tasks/requests/notifications/incidents/tickets/test items, and re-running the seed (all demo passwords back to Demo-2026!). Suites that touch custody also empty the ledger.
- Tests made deterministic: rls phase 3 turns the over-balance block on for its run, phase 4 turns off incident/correction approvals, phase 8 incident approval off, phase 6 deactivates a real portal link after its cleanup (all restored after); e2e phase A creates its own fixture stock; phase 3/45 use the new ItemPicker and new button labels; phase 45 waits for the live preview.
- Results: rls:check all pass; e2e 1, 2, 3, 45, 6, 7, 89, A, B, C all pass; build/lint (0 errors, 1 warning)/tsc clean. Database left clean: 0 transfers, 0 items, 0 tasks/notifications/requests, approvals at defaults, 10 units.
- Design gaps closed: keeper delivery form has receiver + target project side by side and the basket renders as a table grid on desktop; engineer board shows project chips; the driver banner counts pending receives too.

## FIXES_R1 run (branch v3-round-1-custody-rebuild)
### Done so far (commits per step)
- Layout (1-5, 37): view-mode switch removed, static viewport, overflow killed (global `.grid` minmax, scrollable tabs), full-width sheets, iOS "Desktop site" detection. `scripts/sweep.mjs` checks 360px + 980px.
- Shared pieces: Arabic-tolerant search, StickyBar, UndoBar, PhotoField, QtyStepper (chips), useRecipient, RTL Excel writer.
- Delivery on one page with 5s undo (45, 51, 52), handover full/part and return same-place (47, 48, 55, 56), receive "استلمت الكل" (53 partly), picker without condition buttons (38-40, 46, 61).
- Items: two types عدة/مواد (14), one import with type+group chosen first (17, 19, 20), bulk group, admin unit fix, compact balances with in-place correction (12, 13, 58), tools page (21).
- Dashboard (11, 69, 77-80, 57, 25, 26): tiles 3/row chosen by the admin, "بدها إجراء منك" with shortage buttons, today / late maintenance / low-stock blocks (items.min_qty), every card clickable with filters, one `dash_counts()` call, WhatsApp + export from the same numbers.
- Exports (23, 24, 85): `/api/export` (one function per section, PDF or Excel), ExportMenu on the list pages, "تنزيل الكل" = Excel sheet per section, PDF per section (no zip).
- Migrations 0048-0057 applied (0054/0056: correct_balance guard + advisory lock after the security review; 0057 resets saved dashboard layouts once).
### Decisions
- Dashboard layouts saved before the rebuild were cleared once (0057) so everyone starts from the new default.
- Tiles are a library in `src/lib/dashboard/tiles.ts`; the layout JSON gets a `tiles` list (no new table).
- "PDF per section" are separate downloads from the dashboard menu, no zip library.
- Low-stock = warehouse balance (new+used) below `items.min_qty`; items without a minimum never alert.
### Added after the first checkpoint (migrations 0058-0074)
- Evaluations (31-33, 83, 84): results from submitted rows, short form name (0058), `/evaluations/tracking` with a form selector, copy-link fallback (`src/lib/clipboard.ts`), admin menu without "تقييمي"/"فريقي".
- Bugs 34-36, 82, 43, 49: impersonation always ends a stale one first; `/ui-preview` removed; keepers get the warehouse screens (0059/0066, `warehouse_keepers`); maintenance assign list = technicians by default (0060/0061). Item 43/49: the DB has one warehouse only, so nothing was deleted; the balance lookup is per holder and correct.
- Account (28-30, 73): 4 font sizes + sun mode (0062), http push message.
- Requests (22/54): `send_to` (0063): main warehouse by default, another keeper or a person; "بانتظار اعتمادي" hidden unless approvals are on or tasks wait.
- Receive/notifications (53, 64, 88, 89): receive tabs supplier / person / other warehouse, notification deep links (0064), 24h reminder rides the existing `sla_check()` cron, "مادة جديدة" in the picker (pending review row in "بدها إجراء منك").
- Home/nav (8, 59, 60): quick-action buttons on شاشتي, per-role navigation mode bottom / side / none (0065).
- 71/74: "وين العدة؟" and item history pages with Excel/PDF.
- Cleanup (86, 91): `/cleanup` (admin): per category preview, archive/restore (`hidden_at`), delete with typed «احذف» and an automatic Excel backup, nightly retention cron (notifications 90 d, audit log never below 30 d, enforced in SQL), storage indicator, demo wipe with a rolled-back dry run (`cleanup_demo_check`). The real wipe was NEVER executed. Photos are compressed on the phone to ~200 KB.
- 72: quick supplier add + invoice photos on supplier receipts (0071).
- 62: technician flow: بدأت / خلصت, photos and note optional, customer signature pad or reason (0072), call and map buttons.
- 66: `/my-project` (what sits in my project per floor/apartment) + light weekly Excel/PDF "تقرير الأسبوع" through ExportMenu (no scheduling).
- 65: `/guard` screen (entry/exit log `site_logs`, receive goods, report a problem); an exit notifies the project's managers (0073).
- 67/68: permanent per-apartment QR (`apartment_tokens`, 0074, admin only), A5 print page per project (`qrcode` library, the only new dependency), the QR opens the usual portal with project+apartment fixed; one-page rating form with stars; maintenance type buttons with icons.
- 63: mic button (browser speech recognition, ar-JO, hidden when unsupported) in the item and person pickers.
### Decisions (second part)
- Archive uses `hidden_at` (the old `archived_at` already means "date closed" on tickets/incidents).
- Stars are 3 (stored scale 1-3: سيئ / مقبول / ممتاز) so old results stay comparable.
- The guard has no fixed role: the admin gives the screen «حركة البوابة» to any role. Receiving goods reuses `/warehouse/receive`.
- Apartment QR links work through whichever general portal link is active (one is created quietly when none exists).
- Weekly report = last 7 days, from confirmed ledger lines per floor/apartment holder (in, out, missing).
### Skipped / deferred (reason)
- 70 offline queue, 75, 76: Round 2 (approved). 65 exit-mismatch warning: needs open-transfer matching; the exit is logged and the managers are notified instead.
- 66 one-tap approve straight from the notification: approvals already appear as tasks with approve/reject buttons on شاشتي; WhatsApp share of the weekly report not built.
- 60 red counters on the bottom bar: skipped (would need a counters query on every page).
- 85 PDF zip: separate downloads. 81: cannot be tested on a real iPhone; detection is tested with an iPhone user agent.

## R1B (owner's phone test, 17 Dec): DONE
FIXES_R1B.md section 0 (audit, `AUDIT_FIX_R1.md`) + items 3-10; items 1-2 were fixed earlier, 11 is later. Migrations 0078 (nav_counts), 0079 (dash_counts fix), 0080 (project structure + apartment area), 0081-0083 (delete guard, definer helper, retired screen placements). Report with the audit summary on top: `REPORT_FIX_R1B.md`. All e2e suites + rls:check pass; the DB was left at clean defaults with an EMPTY ledger (re-import the Excel). Next: wait for the owner's test.

## Round 2 (branch v3-round-2, CHANGES_R2.md; plan approved 17 Dec)
- Owner correction to the plan: admin passwords must be at least 8 characters (clear Arabic message); normal users have no rules. Resend keys are not available: build the admin email code switched off.
- **Step 1 DONE (cleanup):** deleted .next/dev, .tmp scratch scripts, unused task-card + ui avatar/badge/separator; lint 0 warnings; build and typecheck clean; project size 3.2 GB -> about 0.94 GB (mostly the dev cache). No behaviour change. e2e 1, 2, 3, 45, 6, 7, 89, A, B, C, v3r1 and rls:check all pass (rls:check must run after a suite has emptied the ledger; with the real import it fails 4 balance checks by design, decision 109). e2e-phaseA now creates its own scripts/shots/A folder. DB left at clean defaults, EMPTY ledger (re-import the Excel). :3000 stopped. scripts/shots holds untracked test screenshots: the owner deletes them by hand, do not remove and do not commit.
- **Next: step 2 (users: multi-role / managers / departments, items 1-5).** Order: 2 users, 3 registration, 4 clearance, 5 admin security, 6 Excel look, 7 project custody, 8 custody-files permission, 9 import review, 10 groups, 11 stocktake, 12 snags, 13 technician request, 14 evaluation, 15 voice, 16 offline, 17 regression + REPORT_R2.md.
- **Step 2 DONE (users: multi-role / multi-manager / departments, items 1-5).** Migrations 0084 (`user_roles`, main role kept in `users.role_id` by triggers, union in `has_perm`/`get_me`/keepers/approvers/receivers/directory) and 0085 (`reporting_lines` unique per (user, manager), `user_departments`, `evaluations.evaluator_ids`, self-check). `scripts/users-snapshot.mjs` compared all 23 users (roles, managers, departments, screens, permissions via get_me) before and after: **0 differences**. UI: role / manager / department are multi-select (new, edit tab, bulk edit with add-or-replace, copy); tree shows a person under each manager, drag onto a manager, phone "نقل إلى" (move or add a second manager); the add form pre-fills a temporary password. New: `rls-r2.mjs` (in rls:check), `e2e-r2-users.mjs`. Fixed a desktop-site overflow of the users filter bar (xl breakpoint).
  - Decisions: main role = highest kind, then role order (so `my_kind` / `is_admin` / last-admin guard stay unchanged); old code that writes `users.role_id` / `department_id` directly still works (means "one role/department"); tree has no manual up/down order (sorted by level then name; "نقل إلى" is the phone way); a person with two managers appears under both; the one who submits the manager stage is recorded as evaluator and the other managers' tasks close.
- **Step 3 DONE (self-registration, item 6).** Migrations 0086 (users.status pending/active/rejected, nullable role while pending, `auth_email`, `signup_allowed` rate limit, `create_registration`, `approve_registration`, `reject_registration`, `dash_counts_r2`), 0087 (a person's last role cannot be removed: `ROLE_REQUIRED`), 0088 (`registration_secrets`). Public `/register` (name, username, password, optional phone, bot check). Admin screen `/registrations` (approve with roles / managers / departments / projects / warehouses, reject with reason, delete rejected), dashboard tile + needs-action row. Normal usernames/passwords have no rules; admin passwords need 8+ characters. `e2e-r2-register.mjs` + rls checks.
  - Decisions: a pending account is banned at the auth service, so its password is verified against a scrypt hash in `registration_secrets` (the auth service reports "banned" before checking the password) to show the right "waiting / rejected" message; new accounts get a random internal auth email (legacy ones keep `username@ops.internal`, pinned on rename); passwords outside 8-72 bytes are mapped (sha256) before reaching the auth service; 5 requests/hour per hashed IP, 60/hour overall; a rejected request can be approved later or deleted. `dash_counts()` = base || `dash_counts_r2()`: later steps extend only the latter. seed.mjs now restores exactly one role / department / manager per demo user.
- **Step 4 DONE (براءة ذمة, item 7).** Migration 0089: `person_clearance(user)` (holdings per project, in-transit transfers, warehouses he keeps, projects he manages), `move_all_custody(from, to)` (one confirmed `custody_move` per project holder), trigger refusing to deactivate a person with custody or pending transfers (`HAS_CUSTODY` / `HAS_PENDING_TRANSFERS`, Arabic messages). UI: profile tab «براءة الذمة» (list, move-all with confirm, stop account when clear), printable sheet `/users/[id]/clearance`, Excel/PDF export (section `clearance`). Checked at 360px and desktop-site: no overflow. rls:check has a clearance section.
  - Decisions: transfers in the road block the move (finish or cancel them first); the receiver must be an active person; keeper/manager roles are only warned about (changed from their own screens), not moved automatically.
- **Step 5 DONE (admin security, items 8-9).** Migration 0090: admin accounts lock after 5 wrong tries (others 10; message no longer names a number; guesses against a waiting registration also count), `users.contact_email`, `trusted_devices` + `login_codes` (server-only), email code on a new device built SWITCHED OFF (`settings.admin_security`, needs RESEND_API_KEY + MAIL_FROM + a successful test mail + the admin's own saved address; Settings ← الأمان). Passwords are verified on a throwaway client before any code is sent; fail-closed if the mail cannot be sent. `e2e-r2-security.mjs` + rls checks.

## Cancelled by owner (17 Dec, mid Round 2)
Cancelled, nothing built, no migrations: evaluation schedule/alerts/auto score (14-16), and all custody/warehouse items 10, 11 (11a-11g), 12, 13. Round 1 custody import and exports are unchanged.
Items 6-9 were reviewed for half-built paths: registration (0086-0088), clearance (0089), admin lock + switched-off email code (0090) are each finished end to end, tested (rls:check, e2e-r2-register, e2e-r2-security, clearance rls checks) and committed, so they were KEPT; nothing was removed and no undo migration was needed. They are not extended further.
- **Items 19-22 DONE (customer portal).** Migration 0091: `location_url` / `outside_project` / `project_other` on tickets and apartment ratings; `forms` on `portal_links` and `apartment_tokens` (+ `projects.portal_forms`, `set_qr_forms`); new `design_requests` (+ photos, RLS admin or customers.view, audit, realtime), `portal_submit_design`, `design_set_status`, screen `customers.design` (admin + design manager), dashboard counter `design_new`. Portal: «رابط الموقع» field (loose http(s) check), project list ends with «أخرى» + free name/address, a link offering one form opens it directly, several → big buttons; the admin ticks the forms when generating the general link (and can change them for the active link), per project and per apartment on the QR page. New «طلب تصميم» form, list «طلبات التصميم» (new → in progress → done, note, photos, call/map buttons), tile, Excel/PDF export. Technician map button uses the customer's link; tickets and ratings show «خارج المشاريع».
  - Decisions: item 21 was already true (the portal reads active projects live; `paused`/`done` are hidden), only checked and tested; existing links and stickers keep «صيانة + تقييم»; the apartment-number field is optional for «أخرى»; the location field is text (not type=url) so the Arabic message shows instead of the browser's; design requests notify admins and the design manager. Test: `e2e-r2-portal.mjs`.
## Cancelled by owner (later in the same session)
- Item 17 (voice note) and item 18 (no-internet handling): cancelled completely, nothing built, no migrations 0097 / 0098.
