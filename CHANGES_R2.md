# CHANGES_R2: Round 2 (owner decisions, 17 Dec)

This file replaces the ROUND 2 section of CHANGES_V3.md. Items already built in FIXES_R1 / FIXES_R1B (apartment QR, exports on every page, import type/group before import, warehouse board edit, technician materials from custody, compressed photos, etc.) stay as they are: do not rebuild them, only extend where an item below says so.

## 0. Rules (same as FIXES_R1 section 0)
- Small, clean, simple code. Reuse existing components and tables. No new library unless unavoidable (say why in the plan).
- No extra server load: no polling, no new realtime channels unless needed, counters from one cheap query, scheduled work only through the existing pg_cron.
- Anything big or risky: put it under "Deferred" in the plan with one line why.
- Arabic UI, Arabic digits rules as before, 360px phone + desktop-site checks, every changed screen.
- Commit + PROGRESS.md after each step.

## Step 1. Safe code cleanup (FIRST, before any new feature)
- Remove unused files, components, routes, scripts, styles, old migrations helpers that nothing uses, dead code, duplicate helpers (merge into one), commented-out blocks, leftover debug logs.
- Fix all lint warnings.
- Delete old screenshots in scripts/shots except the latest round; delete temp/log files (.tmp-*, *.log).
- **No change in behaviour or look of any screen.** Every e2e suite must still pass after the cleanup.
- Never touch node_modules, .git, data/, .env.local. Never commit data/custody_sample.xlsx.
- Report the project folder size before and after.

## Step 2. Users
1. **Multiple roles per person:** permissions and menus = union of the roles.
2. **Multiple direct managers:** any of them can evaluate the person.
3. **Multiple departments**, linked projects chosen freely.
4. Easier add; drag a person onto a manager's team (and up/down / select on phone).
5. Existing users migrate automatically without losing anything.
6. **Self-registration for new employees:** login page button "تسجيل موظف جديد": full name, username, password, phone (optional).
   - Username/password have no rules (Arabic, spaces, any characters). Map the username internally to a safe auth identifier; never put Arabic in the auth email.
   - New account is pending: no role, no data; on login it only sees "طلبك بانتظار موافقة الإدارة".
   - Admin gets a notification and a "طلبات التسجيل" list (+ a dashboard tile): approve while choosing roles / managers / departments / projects / warehouses in the same screen, or reject.
   - Supabase public sign-up stays disabled; registration goes through our own server action with rate limiting (Turnstile when keys exist).
   - The admin can still create users directly.
7. **Clearance (براءة ذمة):** a user who holds custody cannot be deactivated; the screen shows what he holds and moves it to another person in one tap (normal ledger movements), then deactivation is allowed. Printable/exportable clearance sheet.

## Step 3. Admin security
8. **Lock after 5 wrong attempts** (for admin accounts; 15 minutes, admin can unlock others).
9. **Code by email when an admin signs in from a new device** (remember the device after success). Needs a real email on the admin account and an email service: tell me in the plan which service and which keys you need (I will add them to .env.local). If the keys are missing, build it switched off with a clear setting, not broken.

## Step 4. Warehouse and maintenance
10. **Stocktake (الجرد):** keeper picks a warehouse (and optional group), counts what is physically there (quick qty input, same QtyStepper), the system shows the differences, each difference closes as a correction (reason optional, as decided in FIXES_R1). Stocktake sheet exportable (Excel/PDF).
11. **Organized import review (opening balance /opening and items import), built around the company file layout** (one sheet per custody type: عهدة مشروع / مهندسين الموقع / مراقب / مقاول / حارس; columns per project/person; rows = items with qty, unit, condition). Before confirming, one clear editable review screen:
    - **Tabs per sheet**, a table: item rows × holder columns (project / person / warehouse), like the file.
    - **Edit any quantity** in place; **change who a column (or a single cell) is linked to** (person, project, warehouse) with the person picker; add or remove a holder column.
    - **Similar names merged:** the screen lists near-duplicate names found across sheets (e.g. "تنك ماء ٢ متر" vs "تنك ماء 2 متر", Arabic-normalized + small typos) → "نفس المادة" (merge, quantities added per holder) or "مختلفة". Existing items in the system are matched the same way.
    - **Units unified:** spellings of the same unit ("بالحبة" / "حبة" / "قطعة" ...) are mapped to one system unit; the review shows the mapping and the admin confirms or changes it once (remembered for next imports).
    - **Type and group per item** (عدة / مواد, group), instead of one type for the whole file:
      - a checkbox on every item row + "تحديد الكل" (of the current filter/search);
      - select items → "ربط بمجموعة" (pick a group or **create a new group right there**) and "النوع: عدة / مواد";
      - filter/tab **"بدون مجموعة"** shows only items not grouped yet, so with hundreds of items nothing gets lost; grouped items leave that list;
      - search box over the items; filter by group;
      - the choices are kept in the draft and applied on confirm.
    - Errors and warnings shown on their rows and **every field fixable in place** right there: الوصف، الرقم، العمود (who it belongs to)، الكمية، الوحدة، الحالة، الملاحظات (e.g. "تلفون IPHONE 12" with empty unit and condition → pick حبة / جديد in the row). Filters الكل / أخطاء / تنبيهات / مادة جديدة stay. Not only "skip".
    - **Confirm = goes straight into each person's custody** as confirmed opening movements: **no waiting, no approval**, names as linked in the review.
    - Draft is kept until confirmed (can leave and come back); after confirm, a summary per person (what he now holds) with Excel export.
    - Replaces the old "sorting screen after import" idea (owner decision).
    - **The company file is THE format of the system** (sample: data/custody_sample.xlsx, never commit it): one sheet per custody category ("عهدة مشروع" → المسؤول: مدير المشروع، "عهدة مهندسين الموقع"، "عهدة مراقب"، "عهدة مقاول"، "عهدة حارس"), a header row with one column group per project ("بركة 24 / م. حازم" = project + person) plus "المستودع الرئيسي", and under each group الكمية / الوحدة / الحالة; rows = الرقم / الوصف. The import reads exactly this, links each column group to the right project AND the right person by the category (e.g. sheet "عهدة مراقب" + column "بركة 24" → the monitor of project 24), and puts each quantity in that person's custody.
11a. **Custody files permission (ملفات العهدة):** a new permission the admin gives to any user/role (e.g. an accountant or the warehouse manager): download the empty template, import and review/edit the file, confirm it, and export custody files (all / one project / one person). Without it the user sees none of these buttons.
    - Every import is logged (who, when, file name, counts) in "الاستيرادات السابقة" with its file attached; the admin is notified when someone else confirms an import.
    - **Undo an import:** the admin (or the same user, within 24 hours and before any later movement on those items) can reverse a whole import in one tap (reverse movements, nothing deleted).
11f. **Groups well organized and shown nicely in delivery/receipt:**
    - Groups page (admin / custody-files permission): add, rename, merge two groups, delete an empty one, **set the order** (drag + arrows on phone), optional icon from a small fixed set. Examples: أجهزة محمولة، عدة، مكاتب، كهربائيات، ميكانيك.
    - In every item picker (delivery, receipt, return, request, stocktake): groups appear as **compact chips in one horizontally scrollable row** (or a 2–3 column grid of small cards), in the admin's order, each with its count; "الكل" first; tapping a group filters the items. Same size on every page.
    - **The layout must never break:** long group names are cut with "…", no row wraps into a big block, nothing changes size when a group is chosen, checked at 360px and desktop-site with real groups (10+ groups, long names).

11g. **Every Excel export looks like the company template:** all exports (balances, transfers, shortages, evaluations, reports, maintenance, history, stocktake, clearance...) use the same company look as data/custody_sample.xlsx: the company header row ("ALKHADDASH FOR HOUSING — شركة الخداش للاسكان"), the report title row (like "إستلام عهدة"), info rows (المسؤول / المشروع / الفترة / تاريخ التصدير), then the table with the same fonts, borders, header colours, column widths, RTL and numbering column "الرقم". Only the columns and rows change per report. Done once in the shared Excel writer (FIXES_R1 item 23), not per page.

11b. **Project custody goes to the project manager:**
    - "عهدة مشروع" (and apartment/project items) goes by default to the **project manager's** custody. In the admin page of each project, the admin chooses who receives the project custody (default: the project manager).
    - The **project manager can delegate**: he gives chosen people in his project the right to act on the project's materials (receive / deliver / return), e.g. the project warehouse manager. Delegation is per project, can be removed, and is logged.
11c. **A warehouse manager per project:** every project can have its own project warehouse and its **project warehouse manager** (set by the admin). One person can hold several jobs at once (e.g. driver + engineer + project warehouse manager) through the multi-role of item 1, all given by the main admin.
11d. **"تنزيل قالب فارغ" = the company file layout exactly:** same sheets, same title rows (company name, "إستلام عهدة", "مسؤول العهدة: ..."), same column groups for every active project (+ المستودع الرئيسي) and the same الكمية / الوحدة / الحالة sub-columns, RTL, same widths and styles, but empty rows. Filling it and importing it must work with no column mapping needed.
11e. **"تصدير العهدة" button:** exports the current custody (latest balances) in **exactly the same layout** as the company file (same sheets, column groups per project/person, qty / unit / condition, numbering, date of export in the title). One click from the custody page and the admin dashboard.
    - **Always live:** balances are never fixed numbers; every receipt, delivery, return, correction, loss or damage changes them at once (e.g. 10 imported, +4 received, −1 lost → 13), and the export always shows the balance at the moment of export.
    - **Zero items stay:** an item with quantity 0 (imported as 0 or reached 0) stays in the system and in the export (shown as 0), and the warehouse manager / admin can still edit it (correction, data) like any other item.
    - **Lost / damaged / used** appear in the export: the الحالة column shows جديد / مستعمل / تالف, and a last sheet "المفقود والتالف" lists losses and damage per person since the last export (or a chosen date).
    - **Export for one person or one project** too (same layout, only his/its columns), from the person page and the project page.
    - Re-importing an exported file must NOT add the quantities twice: the import detects that the system already has balances and offers **"مقارنة وتصحيح"** (show differences per person/item and close them as corrections) instead of a new opening balance.
12. **Pre-handover snag list (ملاحظات قبل تسليم الشقة):** engineer records apartment defects with photos (compressed) and a note, assigns to someone, follows them until fixed; per apartment and per project lists; exportable.
13. **Technician requests a missing material for a task:** from the maintenance job page, "طلب مادة" → material request linked to the job, sent to the main warehouse by default (same request flow as FIXES_R1 item 54); delivered items go to his custody and can be used on the job.

## Step 4b. Customer portal (added 17 Dec, after the plan; build after item 13)
19. **Optional location link in the customer forms:** an optional field "رابط الموقع (Google Maps)" (paste a link; validated loosely, opens in maps). Shown on the request card and on the technician's job (the existing map button uses it when set).
20. **Project "أخرى":** the project list in the portal forms has a last option **"أخرى"** → free text "اسم المشروع / العنوان" + the location link. Used for apartments outside the company projects (the company also does design for other apartments). Such requests show "خارج المشاريع" for the admin.
21. **New projects appear automatically** in the portal project list (and apartments in the apartment list) as soon as the admin adds them; closed projects are hidden from new requests. Check this is already true; fix if not.
22. **Choose which forms a portal link / QR offers:** when generating a link or QR (general, per project, per apartment), the admin ticks any combination of: **طلب صيانة**، **تقييم**، **طلب تصميم** (one, two or all three). The link opens only the chosen forms (one form → opens it directly; several → big buttons). Existing links keep their current forms.
    - **طلب تصميم** is a new simple form: name, phone, project (or أخرى + address), apartment, area (م²) optional, location link optional, description, photos optional. It goes to a "طلبات التصميم" list for the design manager / admin (same simple flow as maintenance requests: new → in progress → done), with a dashboard tile and export.

## Step 5. Evaluation and reports
14. **Automatic evaluation schedule:** manual sending stays; the admin can also set a schedule (every month / 3 months / custom) per form; the cycle then starts and reminds by itself through the existing pg_cron.
15. **Unusual activity alerts** (was FIXES_R1 item 75): very large quantity in one operation vs the usual for that item, repeated shortages on the same person, big corrections, many reversals. Shown in "بدها إجراء منك" with the reason. Simple rules with admin-editable thresholds, computed by the nightly cron (no per-request load).
16. **Automatic employee score** (was FIXES_R1 item 76): from receiving speed, shortages, late maintenance tasks, completed tasks. Monthly, visible to admin and managers only, next to the manual evaluation (not replacing it). Computed by the cron.

## Step 6. Voice note (only if light)
17. **Voice note** next to notes fields (driver, technician, guard, reports, snags): browser MediaRecorder, compressed, max ~60 seconds, optional, played back inline. **Only if it is simple** (no new library, small shared component). If it turns out heavy or unreliable on phones, put it under Deferred and tell me why.

## Step 7. Weak internet (LAST)
18. **No-internet handling:**
    - A clear bar "لا يوجد اتصال بالإنترنت" when offline.
    - What the worker did in delivery / receipt / return / request / maintenance start-finish is **saved on the phone** and **sent automatically when the connection returns**, marked "بانتظار الإرسال" until sent.
    - Every queued operation has an idempotency key so it is never done twice.
    - If the server rejects it when it is sent (e.g. data changed), show it clearly to the worker with the reason.
    - Keep it simple; if a part is truly risky, say so in the plan.

## Not in Round 2 (owner decision)
WhatsApp login link, warranty / handover date, guard exit-mismatch warning, multiple photos full-screen in reports and photo buttons everywhere (beyond what exists), quantity takeoff per project (later), year close (Round 3).

## Testing
- All e2e suites + rls:check must pass at the end; the database may be wiped (test data), leave it at clean defaults.
- New e2e for: multi-role menus, self-registration approve/reject, clearance, admin lock, stocktake, sorting screen, snag list, technician request, evaluation schedule, offline queue (simulate offline in Playwright).
- At the end: build, lint (0 warnings), typecheck, rls:check, all suites, then REPORT_R2.md (per item, decisions, deferred, short test list).
