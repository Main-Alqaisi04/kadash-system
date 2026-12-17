# REPORT_FIX_R1: ما تم في دفعة الإصلاحات الأولى

Branch: `v3-round-1-custody-rebuild` (not pushed). Migrations 0048 – 0075. Source list: `FIXES_R1.md` (91 items; 75 and 76 are Round 2 as agreed).

## Read this first
0. After the code review: the portal off-switch is honoured by apartment QRs, the apartment is fixed server-side, the demo wipe keeps real holders and clears the site log (0076), and the weekly report filters in the query.
1. **I did not run the e2e suites 2, 3, A, B and v3r1.** Their cleanup step empties the custody ledger (`reset-custody`). The database now holds your real opening import (OB-2026-003xx, 15 Dec) and pending transfers, so running them would delete real data. The other suites (1, 45, 6, 7, 89, C) end with `restore-defaults`, which deletes all tasks, notifications, requests, incidents, tickets and messages, so I held those back too. Run them on a copy of the database, or tell me it is fine to wipe the test rows and I will run all of them.
2. `npm run rls:check`: every new check passes (`scripts/lib/rls-fixes-r1.mjs`). 7 older checks fail only because of the data in the database today, not because of the code: a non-empty ledger (balances of guard1, the manager, the engineer, the meter test, 4 checks), the admin's `warehouse.receive` screen set to hidden in the roles page (1 check), and a ticket left assigned to the driver (1 check). They pass on a clean demo database.
3. build, lint (0 errors, 10 old warnings) and typecheck are clean. Checked at 360px and in desktop-site mode (980px), no horizontal overflow: dashboard, tracking, results, account, requests, shortages, custody, stock, maintenance, reports, transfers, ratings, tools, where-is-it, item history, cleanup, my-project, guard, QR print, home.
4. Never executed: the demo-data wipe and any reset. `data/custody_sample.xlsx` was never committed. Screenshots are in `scripts/shots/FIX-R1/` and are git-ignored (they show real names).

## What was done, per item
- **1-5, 7, 27, 37, 81 layout:** view-mode switch removed, static viewport, no sideways scroll, full-width sheets, iOS desktop-site detection.
- **6, 38-40, 46, 61 lines and sticky bar:** compact line rows, quantity chips, sticky action bar above the bottom bar.
- **8, 59, 60 home and nav:** 3-4 big action buttons, driver banner removed, per-role nav mode (bottom / side / none). *Red counters on the bottom bar: skipped.*
- **9, 10, 57 shortages:** sender preselected, initials fixed, «انوجدت» / «فقدان على فلان» on the dashboard.
- **11, 25, 26, 69, 77-80 dashboard:** small tiles 3 per row chosen by the admin, order action / today / late / low stock, everything clickable with filters, WhatsApp summary and export from the same counters.
- **12, 13, 58 balances:** compact, edit in place, reason optional (audit log keeps who/when/before/after).
- **14-20 items:** two types عدة / مواد, one import (type and group first), bulk change, one edit screen; 0075 fixed the opening import creating the retired `asset` class.
- **21 tools page, 71, 74 «وين العدة؟» and item history** with export.
- **22/54 requests:** many items, sent to the main warehouse by default or another keeper or a person.
- **23-26, 85 exports:** one `/api/export` and one ExportMenu on 11 pages; «تنزيل الكل» = Excel sheet per section; PDF per section as separate downloads.
- **28-30, 73 account:** 4 font sizes, sun mode, push-message text.
- **31-33, 83, 84 evaluations:** results from submitted rows, short form name, `/evaluations/tracking`, copy-link fallback, admin menu cleaned.
- **34-36, 43, 49, 82 bugs:** impersonation, `/ui-preview` removed, keepers get the warehouse screens, technician-only default list. 43/49: only one warehouse exists, nothing deleted; balance lookup is per holder.
- **41-42, 44-45, 47-48, 50-53, 55-56, 61-64, 88-90 delivery, receive, notifications:** one-page delivery with 5-second undo, full/part handover, return to the same place, «استلمت الكل», notification deep links, 24h reminder (existing cron), «مادة جديدة» appears under «بدها إجراء منك».
- **62 technician:** بدأت / خلصت, photos and note optional, customer signature (or a reason), call and map buttons.
- **63 voice search:** mic button (browser speech recognition, ar-JO), hidden when unsupported.
- **65 guard:** `/guard` with entry/exit log, receive goods, report a problem. An exit notifies the project's managers. *Exit-mismatch warning deferred (approved).*
- **66 engineer/PM:** `/my-project` + light weekly Excel/PDF «تقرير الأسبوع» (last 7 days, per floor/apartment: in, out, missing). *No scheduling, no WhatsApp share, no one-tap approval inside the notification (approvals are tasks with buttons on شاشتي).*
- **67, 68 customer QR:** permanent QR per apartment (admin only), A5 print page per project, the QR opens the portal with project and apartment fixed; one-page rating with stars; maintenance types as icon buttons. New library: `qrcode` only.
- **72 suppliers:** quick add and invoice photos on supplier receipts.
- **86, 91 cleanup and storage:** `/cleanup` with preview, archive/restore, delete (typed «احذف» + automatic Excel backup), retention cron, storage indicator, demo wipe with preview (and a rolled-back dry run). Photos compressed to ~200 KB on the phone. Audit log can never be cut below 30 days (enforced in SQL after the security review).
- **87:** admin menu without «فريقي».

## Skipped or deferred
70 offline mode, 75, 76 (Round 2). 65 exit-mismatch warning. 60 red counters. 66 one-tap approve inside the notification and WhatsApp share. 85 zip. 81 real iPhone test (I cannot; detection works with an iPhone user agent). Year close (Round 3).

## Decisions
Archive uses `hidden_at` (old `archived_at` means "date closed"). Stars are 3 so old ratings stay comparable. The guard is a screen the admin gives to a role (no new role). Apartment QR links work through the active general portal link. Details in `PROGRESS.md`.

## Short test list for you
1. Phone, normal and «Desktop site»: open شاشتي, dashboard, delivery: no sideways drag, nothing cut.
2. Deliver 2 items to a person, press undo within 5 seconds; then deliver again and receive with «استلمت الكل» from the notification.
3. Add a new item from the picker: it shows under «بدها إجراء منك» for the admin.
4. Supplier receipt: add a new supplier and two invoice photos; open the receipt and see the photos.
5. Technician: open a job, بدأت, add a material from the custody, sign on the screen, خلصت.
6. Project page, «ملصقات QR للشقق», print one sheet, scan it with your phone: apartment is fixed in both forms.
7. `/my-project` as an engineer, «تنزيل» → Excel.
8. Guard screen: log an exit; the project manager gets the notification.
9. `/cleanup`: preview only (do not delete), check the storage bars.
10. Run the e2e suites on a copy of the database (see the first note).
