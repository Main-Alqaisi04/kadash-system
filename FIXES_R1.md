# Fixes after testing Round 1 (owner's list from phone testing)

Screenshots are in `bugs/01.png` … `bugs/38.jpg`. Each item says which screenshot shows it.
Owner's decisions in this file override CHANGES_V3.md where they differ.

## 0. THE RULE (applies to every item)
- **Small, clean, simple code.** Reuse existing components and tables; no new libraries unless unavoidable (say why in the plan).
- **No extra load on the server:** no polling loops, no new realtime channels unless needed, no heavy queries on page load; counters via one cheap query/view; paginate lists; reminders/alerts via the existing pg_cron job, not new workers.
- If an item would be big, risky or heavy, **do not build it**: list it in the plan under "Deferred" with one line why.
- Remove dead code and unused files you touch. Each step must leave the app working.

## A. Phone / desktop layout (highest priority)
1. **Remove the phone/desktop switch from حسابي.** The layout must follow the browser only: normal phone browser = phone layout; Chrome "Desktop site" = full desktop layout. Nothing else may switch it.
2. **Layout jumps by itself.** On the phone, opening a picker, a sheet, a list or the keyboard switches the page to desktop layout (bugs/19, 20, 21, 23, 24, 25). Must never happen.
3. **Horizontal overflow on /items** (bugs/07, 08, 09): the page is shifted sideways, the header goes right and the bottom bar goes left, the screen looks split. No page may scroll sideways at 360px.
4. **Desktop mode on a phone must also work completely**: every button works and everything is tidy, not half-cut (bugs/19, 25).
5. **Sheets on phone** (add item, edit item, correction, import) open as narrow side panels that are cut off with a blurred strip beside them (bugs/06, 08, 10, 23). On phone: full-screen or bottom sheet, save button fixed at the bottom.
6. **Selected item rows in delivery/receipt are too big.** Name, quantity and condition must be one compact tidy row, same sizes as the other fields.
7. Check EVERY screen at 360px for both layouts, with real data, and fix all cut-offs and overlaps.

## B. Worker screens (driver, guard, technician, ordinary workers)
8. **(bugs/01) Driver home must be much simpler.** Remove the big "شحنات معلقة في عهدتي" banner. Keep only what the worker must do now. Admin messages stay but smaller.

## C. Shortages
9. **(bugs/02, 03) Loss on whom:** the sender is selected by default and shown by name ("المُسلّم: فلان"). The admin taps confirm and the loss goes on him, without needing to know or search who he is. "Choose someone else" stays available. Today the field says "اختر الشخص" and the confirm button is disabled.
10. **(bugs/03) Person picker initials** show "ح)" from "حسن (حارس)". Build initials from the name only.

## D. Admin dashboard
11. **(bugs/04) Everything is too big.** Reduce cards, numbers and text by about 10–20%. The "تخصيص اللوحة" button at the top is cut off under the header.

## E. Balances / warehouse
12. **(bugs/05) Balances table on phone** is cut off with sideways scroll and bad spacing. Use compact cards. Negative balance = just "-3 حبة" in red with an icon; remove the long text "رصيد سالب: سُلّم أكثر من المسجّل". Reduce the big empty spaces at the top.
13. **(bugs/06) Correction = full edit.** From the correction screen the admin can fix everything: quantity, name, unit (زوج / حبة / متر…), type, group. **The reason is OPTIONAL** (owner decision; overrides "mandatory reason" in CHANGES_V3). Still record every change in the history.

## F. Items
14. **Only two types: عدة and مواد.** Remove "أصل" and "مستهلكة" everywhere (add/edit item, filters, counters, tools page). Migrate existing items: أصل → عدة, مستهلكة → مواد.
15. **Group field** in add/edit item (كهرباء، صحية، سباكة، حجر، أدوات كهربائية… admin-defined), easy to pick.
16. **(bugs/25) Full edit of any item**: every field editable from one clear screen.
17. **(bugs/07, 24) Import set every item as أصل** (189 أصل). Let the admin choose type/group before import (R2 item 47) and add a bulk "change type/group" for selected items. The bulk dropdown currently opens on top of the table header.
18. **(bugs/09) The tabs bar** (المواد، المجموعات، قوائم جاهزة، بانتظار المراجعة، الوحدات) is too big and stretches the page. Make it compact and scrollable inside its own row.
19. **(bugs/10) "استيراد من Excel" on /items rejects the company file** ("لم يُعثر على عمود الاسم") in both layouts, and the panel is long and ugly. Keep ONE import only (the flexible one with column mapping) and remove the duplicate.
20. **Explain the buttons:** "تنزيل القالب" and "استيراد من Excel" need a one-line explanation under them (template = empty Excel with the right columns to fill; import = upload a filled file). Better: one button "استيراد من Excel" that offers the template inside.

## G. Tools page
21. **(bugs/17, 18, 19) Simplify the tools page.** Remove the "بأرقام تسلسلية" tab and the "العدة والأصول / العدة فقط / الأصول فقط" filter. Remove the mixed totals (3,600 قطعة, +68.39 متر). Columns/card: المادة، عند الموظفين، عند المقاولين، تالفة/مفقودة. Remove "النوع" and "في المستودع". Smaller and clearer. Negative numbers in red.

## H. Requests
22. **(bugs/13) Material request:** the requester must be able to choose who/which warehouse to request from, and add many items in one request. Empty-state text still says "للشقة أو الطابق"; hide "بانتظار اعتمادي" when approvals are off.

## I. Exports and WhatsApp
23. **(bugs/14, 16) Every Excel export must be right-to-left** (sheet RTL, Arabic column order from the right), with columns wide enough, bold header and frozen first row.
24. **(bugs/16) Shortages export:** remove the "الرقم" (INC-…) column. Columns: المادة، الكمية، الوحدة، المُسلِّم، المستلم، العهدة، الحالة/الملاحظة.
25. **(bugs/14) Dashboard export** still uses the old dashboard. Rebuild from the new simplified dashboard.
26. **(bugs/15) WhatsApp daily summary** is wrong (24 pending requests while /requests is empty) and ugly. Use the new numbers, make them match the screens, and format it nicely (title, date, one line per number with an emoji/icon, short).

## J. Account settings
27. **(bugs/11) Remove "طريقة العرض على الجوال"** (see A1).
28. **(bugs/12) Font size:** add a smaller option (صغير / عادي / كبير / كبير جداً). Night mode stays.
29. **(bugs/12) Install guide picture** is an empty phone outline. Use clear step pictures.
30. Notifications message on http: say that notifications need the installed app / https, not "the phone is unsupported".

## K. Evaluation, portal, ratings
31. **(bugs/20) Evaluation results do not update.** Two employees completed their evaluation, results still show 0 of 21 (0%). Results must update live from submitted evaluations. Also check the name typo "تقيم" → "تقييم" in defaults.
32. **(bugs/21) "نسخ الرابط" does not copy** on the phone. (On http the clipboard API is blocked: add a fallback — select the text / share button / WhatsApp share.) The system also hung on this page.
33. **(bugs/22) Apartment ratings page never loads** (only skeletons). Fix.

## K2. Delivery / receipt / return screens (bugs/26–33)
37. **(bugs/26, 31, 33) Page shifted sideways** on delivery and receive screens: a dark strip on one side, header offset, content cut. Same overflow bug as A3.
38. **(bugs/31, 33) The "التالي" button** is half width, cut off and covers the last card. Full width, fixed above the bottom bar, never covering content.
39. **(bugs/26, 31, 33) Selected item card too big** (huge quantity box, big مستعمل/تالف buttons, long warning). Compact row: name + small −/qty/+ + small condition chips. (Same as A6.)
40. **(bugs/31, 32, 33) Zero-balance warning repeated on every item** ("ما في رصيد مسجّل. يمكنك إضافتها وسيظهر تحذير."). Show a short grey "لا يوجد رصيد" only; show the warning once, in the summary.
41. **(bugs/28, 29) Delivery sheet ("سلّمت لفلان") cut off:** item names and quantity boxes are clipped on the side. Full-screen on phone.
42. **(bugs/30) Photo field shows English "Choose File / No file chosen".** Replace with an Arabic camera button "📷 صوّر أو اختر صورة" and a thumbnail.
43. **(bugs/27) Return-surplus warehouse list shows a duplicate/test warehouse "مستودع"** next to "المستودع الرئيسي — مستودع", and the target project field shows "مستودع". Clean leftover test warehouses and show plain names.
44. **(bugs/29, 30) Target project** is read-only ("يظهر بعد اختيار المستلم"). Make it selectable (already agreed in V3 R1-A4).

## K3. Owner notes on delivery / receipt / return (bugs/26–33)
45. **Remove the condition buttons (مستعمل / تالف) from the item picker** in delivery, receipt and return. Adding an item = name + quantity only. Damage is reported separately with "بلّغ عن تلف" (photo), not chosen per line.
46. **The picker list looks good until you press "إضافة"**: then the item card grows huge and the whole screen gets bigger and breaks (bugs/26, 31, 33, and the two extra screenshots). After "إضافة" the item stays a small row (name, −/qty/+, delete). The screen size must never change.
47. **"سلّمت لفلان" (driver/any holder handing over) = two clear choices:**
    - **تسليم كامل** (default, big button): shows the recipient's name and hands over everything of that shipment in one tap. No quantities to fill.
    - **تسليم جزء**: choose items and quantities freely (any amount, no fixed rule).
    The screen must stay small and tidy in both cases.
48. **"إرجاع فائض للمستودع" = two choices:**
    - **إرجاع لنفس المكان**: back to where the items came from (the original sender/warehouse), one tap.
    - **أحدد بنفسي**: choose the warehouse (main or a project warehouse, both listed with clear names), items and quantities.
    Today the list shows "مستودع" that cannot be selected or understood (bugs/27).
49. **BUG — balance not found:** "آلة حاسبة" exists in the warehouse but the delivery screen says "لا يوجد رصيد / ما في رصيد مسجّل" (bugs/31, 32, 33). Check balance lookup per warehouse after the multi-warehouse migration and after import (opening balance may be on another holder/warehouse). Every item must show its real balance in the chosen warehouse.

## K4. Back button
50. **Rename "رجوع للخطوة السابقة" to "رجوع"** everywhere. It goes back to the screen the user came from (like the phone/browser back): e.g. مهامي → العدة → رجوع = مهامي. If there is no previous screen (opened from a notification or a link), go to the parent screen, and if none, to the home screen (شاشتي / اللوحة). Inside a multi-step flow, رجوع goes to the previous step only while the flow is open.

## K5. Fewer taps (owner decisions)
51. **Warehouse delivery on ONE page**: recipient at the top, items below, one "تسليم" button at the end. No 3-step wizard.
52. **No summary screen and no full success screen.** The operation runs immediately; a small bar shows "تم ✓" for 5 seconds with a **"تراجع"** (undo) button, then disappears. Undo cancels the transfer (it is still بالطريق).
53. **Receive in one tap:** the shipment card on شاشتي and the notification have a direct **"استلمت الكل"** button. "تعديل" opens the details for a partial receipt.
54. **Material request (replaces item 22):** many items in one request; the request goes to the **main warehouse by default**, and the requester can switch to a project warehouse or a person.
55. **Driver handing over a request:** the requester is pre-selected ("سلّمت لفلان" ready in one tap); can change to another person.
56. **Person picker shortcuts:** the last 3 people I delivered to appear at the top as quick buttons; for warehouse keepers, drivers are listed first.
57. **Shortages on the admin dashboard:** "انوجدت" and "فقدان على فلان" buttons directly on each card, no need to open another page.
58. **Balance correction:** tap the quantity on the warehouse board and edit it in place (reason optional). Other item data from the "تعديل" button.

## K6. Simpler screens for employees (owner decisions)
59. **شاشتي for every employee:** 3–4 big buttons for their daily actions (e.g. driver: استلمت / سلّمت / طلب مواد), and their tasks listed below.
60. **Navigation chosen by the admin per role:** bottom bar with 4 buttons + "المزيد" (with red counters), OR side menu ☰, OR no bar (everything from شاشتي). Setting in the admin roles page; default = bottom bar.
61. **Quantity input:** − / + buttons with the number editable by typing (numeric keypad opens), plus quick chips 1 · 5 · 10 · الكل.
62. **Technician maintenance task:**
    - one button that changes بدأت ← خلصت, time recorded automatically, photo optional;
    - materials used: suggested from his own custody, he picks what he used and it is deducted from his custody;
    - customer signature on the phone when closing (optional to skip with a reason);
    - call-customer and open-map buttons on the task card.

63. **Search everywhere (items and people):** Arabic-tolerant (normalize in a small shared function; no search server) (أ/ا/إ/آ, ة/ه, ى/ي, extra spaces, small typos — "الة حاسبه" finds "آلة حاسبة"), plus a mic button for voice search (browser speech recognition, ar-JO; hide the button if not supported).
64. **Notifications:** tapping one opens the exact operation with its action button (e.g. "استلمت الكل", "موافقة"). Automatic reminder when something stays pending more than 1 day (shipment not received, request not answered, shortage open).
65. **Guard (حارس) شاشتي — 3 big buttons:**
    - **دخول / خروج:** log materials or vehicles entering/leaving the site in one tap + optional photo (plate/load) + optional note.
    - **استلام بضاعة:** receive goods at the site on behalf of the project (goes to the project warehouse, the project manager is notified).
    - **بلاغ مشكلة:** photo + voice note, sent to the project manager.
    - Suggestion: on **خروج**, if the items leaving don't match an open transfer from this project, show a warning and notify the project manager (anti-loss).
66. **Engineer / project manager:**
    - approve or reject requests in one tap from the notification;
    - "مشروعي" page: what every person in my project holds (custody and materials), one tap per person;
    - weekly project report ready automatically (what came in, what went out, shortages, per floor), with Excel and WhatsApp share.

67. **Customer portal by apartment QR (no login):**
    - the admin generates one QR per apartment; its link is **permanent** (never changes, stored), so it can be printed once and stuck in every apartment;
    - a print page: one A4/A5 sheet per apartment (logo, apartment no., QR, short Arabic text), and "print all apartments of a project";
    - the same QR opens two big buttons: **بلاغ صيانة** and **تقييم**;
    - maintenance report: ready type buttons with icons (ماء، كهرباء، أبواب، ...) + description + optional photo.
68. **Evaluation form:** all items on one page, stars per item, one optional note, one "إرسال" button.
69. **Admin dashboard order:**
    1. "بدها إجراء منك" at the top: shortages, new registrations, pending items (with direct buttons, item 57);
    2. today's movement (who delivered what to whom);
    3. late maintenance reports;
    4. low-stock alert (admin sets a minimum per item; warn when the warehouse balance goes below it).
70. **Offline (move from Round 2 into this round if small, else keep in Round 2):** the employee keeps working; operations are saved on the phone with a "بانتظار الإرسال" mark and sent automatically when the connection returns.

## K7. Extra features chosen by the owner (do in a later step of this round, or move to Round 2 if large — say which in the plan)
71. **"وين العدة؟"**: search any tool/item and see who holds it now, how many, and since when (from the ledger). One tap on a person opens his custody.
72. **Receive from a supplier:** the keeper records goods arriving from a supplier (supplier name, items, quantities) + photo of the invoice (one or more). Goes into the chosen warehouse. Suppliers list with quick add.
73. **High-contrast "sun mode":** a toggle in حسابي next to font size: stronger contrast, bolder text, bigger buttons, for use outdoors.
74. **History per item:** open any item and see its full story: who delivered what to whom, when, shortages, corrections, with filters by person/project/date and Excel export.
75. **DEFERRED to Round 2 (do not build now).** Unusual activity alerts to the admin:** e.g. a very large quantity in one operation (vs the usual for that item), repeated shortages on the same person, corrections of big amounts, many reversals. Shown in "بدها إجراء منك" with the reason.
76. **DEFERRED to Round 2 (do not build now).** Automatic employee score from their work:** speed of receiving, number of shortages, late maintenance tasks, completed tasks. Visible to the admin and managers only, monthly, next to the manual evaluation (not replacing it).
- Not now: vehicles tracking, monthly custody acknowledgement, "left at site" delivery, PIN/fingerprint login, help "?" button, training mode.

## K8. Admin dashboard (bugs/34.jpg, 35.png)
77. **Every number/row on the dashboard must be clickable and open the exact filtered list.** Bug: in the "الزبائن" card (34.jpg) tapping "تقييمات جديدة", "طلبات صيانة", or any rating row does nothing. Rule for the whole dashboard: every tile, counter, row and "عرض الكل" opens its page already filtered (e.g. تقييمات جديدة → ratings list filtered to new; a rating row → that rating's details).
78. **Remove "شقة غير مطابقة"** from the customers card (and anywhere else on the dashboard).
79. **Smaller tiles on phone (35.png):** "مواد ناقصة / بالطريق / طلبات جديدة / صيانة عاجلة" about 30% smaller (less height, smaller number and padding); allow 3 tiles per row on phone where they fit. Lists and section cards smaller too (tighter spacing, smaller titles).
80. **Dashboard widgets the admin controls:** in "تخصيص اللوحة" the admin can:
    - add tiles from a library (e.g. تقييمات جديدة، طلبات صيانة، بلاغات متأخرة، مواد قربت تخلص، تسجيلات جديدة، تحويلات اليوم، عهد قديمة، نواقص مفتوحة...);
    - show/hide each tile and section;
    - reorder by drag (and up/down arrows on phone);
    - settings saved per user (and optionally per role as a default).
    - Also fix the "تخصيص اللوحة" button being cut off at the top (35.png, item 11).

81. **(bugs/36.jpg, 37.jpg — menu shows "Request Mobile Website", so desktop mode IS on, yet the phone layout with the bottom bar is still shown) iPhone Safari "Request Desktop Website" does not switch to the desktop layout:** with it ON the page still shows the phone layout. Safari on iPhone may keep width=device-width; detect desktop mode reliably on both Chrome Android and Safari iOS (e.g. Safari sends a Macintosh user agent with touch support — maxTouchPoints > 1) and use the full desktop layout. Item 1 still applies: no switch in حسابي; the browser decides. Test on Safari iOS too (layout, PDF/Excel download, share, copy link).

82. **Assigning a maintenance task:** the person list shows by default ONLY people who do maintenance work (technician role / maintenance permission to perform tasks), not managers or other staff. Keep the existing "إظهار كل الموظفين" toggle as is, to show everyone when needed. Same rule wherever a maintenance task is assigned or reassigned.

## K9. Evaluations, exports, cleanup, receiving (owner, latest)
83. **(bugs/38.jpg) Evaluation tracking shows only the first form.** When several evaluation forms/cycles are sent, the dashboard "متابعة التقييم" and "التقييم" cards track only the first one; the second has no tracking at all. Fix:
    - a small selector on the tracking card to switch between forms (shows each form's **short name or number**, set by the admin with one tap when creating/editing the form; long names like "ffffffffff 2026" must not break the layout);
    - remove fixed labels that add nothing ("الدورة الحالية" etc.);
    - "عرض الكل" on the tracking card opens a dedicated **evaluations tracking page** (all forms, each with its stages, counts, who is late, open each person), reachable from the dashboard like the other sections, not view-only.
84. **Remove "تقييمي"** from the admin (menu and page). Other roles keep theirs only if they are evaluated.
85. **PDF + Excel on every list page:** evaluations, employee evaluations, customer ratings, custody, balances, maintenance reports (البلاغات), losses/shortages, requests, transfers. Each page has one "تنزيل" button → PDF or Excel, exporting what is shown (with current filters). Plus one admin "تنزيل الكل" page that exports all of them (Excel: one sheet per section; PDF: one file per section, zipped). Same RTL Excel style as item 23. One shared export helper, not code per page.
86. **Admin data cleanup page ("تنظيف البيانات"):**
    - choose categories: evaluations (per form), customer ratings, maintenance reports, notifications, activity logs, old closed shortages, etc.;
    - for each: **all** or **part** (date range, project, form, status);
    - before deleting, show an exact summary: "سيتم حذف: 23 تقييم من نموذج X، 140 إشعار قبل 1/11، ..." and require typing **احذف** + a confirm button;
    - automatically download an Excel backup of what will be deleted first;
    - delete in the database in one transaction, refresh counters/caches, then show what was actually deleted (re-count to verify);
    - **custody ledger, balances, items and users are NOT deletable here** (deleting part of the ledger breaks balances); for those only the existing full reset to defaults, admin only, with the same confirmation.
    - admin only, logged in the audit log.
87. **Remove the "فريقي" list from the admin.**
88. **Receive goods: choose the sender:** a supplier (as now) OR a team member (any employee) OR another warehouse. Receiving from a team member reduces his custody (same as a return).
89. **Add an unregistered item during delivery or receipt:** "مادة جديدة" in the item picker → name, quantity, type (عدة / مواد), optional note/photo → it is created as a new item flagged "جديدة – بحاجة مراجعة" and the operation goes through normally. The admin sees new items in "بدها إجراء منك" to rename, merge with an existing item, or set the group.
90. **Item picker when delivering (especially from the warehouse):**
    - default shows **only items available** at the sender (balance > 0), so the list is short;
    - a toggle at the top: **المتوفر / الكل**;
    - choosing an item with zero or not enough balance is **allowed** (data may be inaccurate at the start) with one small inline note "الرصيد المسجل: 0", not a blocking error and not repeated on every item (item 40); the balance may go negative and it shows to the admin as a balance to correct.
    - fix item 49 together with this (per-warehouse balance lookup).

91. **Cleanup extras (part of item 86):**
    - **Compress photos on upload** (in the browser, before sending): max ~1600px, WebP/JPEG ~0.7 quality, target ≈200KB; voice notes in a compressed format. One shared upload helper.
    - **Automatic cleanup** via the existing pg_cron job: read notifications older than 90 days and old activity logs are removed; the admin can change the days on the cleanup page.
    - **"حذف بيانات التجربة" button** (before launch): removes all demo/test accounts and operations, keeps items, groups, projects, apartments and warehouses. Same exact-summary + type "احذف" confirmation and Excel backup.
    - **Storage indicator** on the cleanup page: database size and files size used vs the plan limit.
    - **Archive before delete:** evaluations, ratings and maintenance reports are first **archived** (hidden from screens and dashboard counters, still stored, can be restored, filter "المؤرشف" on their pages). Permanent delete is a second optional step on the cleanup page.
    - Custody ledger: no partial delete; **year close** (old movements summarized into opening balances + Excel) is planned for Round 3, not now.

## L. Other
34. **Impersonation:** "الدخول كهذا المستخدم" says "أنت داخل كمستخدم الآن" while no impersonation bar is visible (started in another tab). Show the "رجوع لحسابي" bar in every tab, or end the old impersonation and start the new one directly.
35. Remove `/ui-preview` before launch.
36. Keepers of a warehouse get the warehouse screens automatically (from the Round 1 report).
