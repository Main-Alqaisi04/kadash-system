# REPORT_FIX_R1B: audit of FIXES_R1 + the new items from the phone test

Branch: `v3-round-1-custody-rebuild` (not pushed). Migrations 0078 – 0083. Full per-item audit: `AUDIT_FIX_R1.md`.

## Audit summary (FIXES_R1 items 1-91, checked in the code)
**Found: Done 84 · Partly 4 · Not done 3.** Deferred by your approval: 70, 75, 76, 65 exit-mismatch, 85 zip, year close.

**Partly (found, now fixed except 81):**
- 14: the dashboard items card still showed «مستهلكة / أصول» → now عدة / مواد.
- 63: tolerant Arabic search was only in the pickers → now also in /items, /users, /projects lists; mic in the global search.
- 66: weekly report had no WhatsApp share → «مشاركة واتساب» added (on demand, no scheduler).
- 81: iPhone "desktop site" detection exists but I cannot test on a real iPhone → **still needs your phone**.

**Not done (found, now built):**
- 60: red counters on the bottom bar → `nav_counts()` (0078), read once in the layout and again only after a notification arrives.
- 64 / 66: one-tap «استلمت الكل» / «موافقة» / «رفض» inside the notification card.

**After this round: Done 90, Partly 1 (81), Deferred as approved.**

## New items (FIXES_R1B 3-10)
- **3** the basket is now below the item list, above the sticky button, in the one shared picker (every delivery / receive / return / request page).
- **4** the chips 1 · 5 · 10 · الكل open as a small popup under the row after the first «+» (or a tap on the number); «+» / «−» always add / subtract 1; the row never changes size. One shared QtyStepper.
- **5** شاشتي by kind: warehouse staff (deliver, receive from supplier / employee / warehouse, receive return, requests and shipments waiting), driver (his own custody only: استلمت، سلّمت، إرجاع، طلب مواد، بالطريق), everyone else (تقييمي، استلام، تسليم/إرجاع only if they hold custody, custody summary, tasks). A block shows only when it has something.
- **6** top numbers: «بالطريق» counted every pending transfer while its list shows three types (fixed, 0079); «عهد قديمة» opened a page that ignored the filter (tile removed); «today» used the server clock (now the Amman day everywhere, one helper). The old fixed KPI row is removed; its useful numbers are tiles now (صيانة جارية، بانتظار الاعتماد). The admin picks the tiles in «تخصيص اللوحة»; default is 4 tiles.
- **7** the transport card: each number opens exactly its own shipment list (/transfers?view=received|transit|handed|late) with from, to, items and quantities, time, status; each row opens its receipt. The list and the number use the same rule. (There is no separate "driver" column: the from/to names are the holders, which include the driver.)
- **8** «الشقق» is merged into «المشاريع»: the project page has a floors editor (number of floors → floor rows; per floor the number of apartments, auto-numbered and editable; «نفس العدد لكل الطوابق»; status per apartment); the create-project form has optional floors and apartments per floor. One transaction saves everything (`save_project_structure`, 0080). **Nothing lost:** all existing floors, apartments, ids and QR tokens stay (tested on a temporary project; counts before and after are equal: 16 apartments, 8 tokens). An apartment that is in use (custody, request, ticket, rating) cannot be removed (the message names it).
- **9** the «النموذج» field and tab are gone; optional «المساحة (م²)» added (filled from the old type's area when it had one). The table and column stay in the database. The rules screen offers floor rules only for new rules.
- **10** QR: «QR عام» (printable QR of the same general link, shown right after you generate the link, because the link is stored hashed) and «حسب المشروع» (A5 sheet per apartment, «طباعة الكل» or one apartment). Found and fixed: opening the sheets with `?apt=` used to replace a QR link on a plain page load; now a button with a confirmation does it.
- **11** not built (as agreed); project → floors → apartments are plain tables, so a quantity takeoff can attach later.

## Security review notes (automatic reviews of my commits)
Three findings on 0080 – 0082, all fixed: an apartment delete could silently unlink tickets or ratings (FK is SET NULL) → explicit guard (0081); RLS could hide those rows from a project editor → the guard became a definer helper (0082); the helper then answers only for admin / projects.edit (0083).

## Tests (you allowed wiping)
- typecheck, lint (0 errors), build clean; `rls:check` passes ("All RLS checks passed").
- e2e suites 1, 2, 3, 45, 6, 7, 89, A, B, C and v3r1 all pass. Tests changed for the new UI: 25 menu screens (was 26), the number tiles replace the five KPI cards, the rule for an apartment model is created directly (the screen offers floor rules only), suite B picks the keeper's own warehouse (a second warehouse «مستودع مشروع» exists in your database; I did not touch it), suite 7 finds the evaluation card by its content. Suite 45 failed once on dashboard timing and passed on the re-run.
- Checked at 360px: home (keeper, driver, engineer), project structure, QR sheets, portal link page, dashboard, transport lists: no sideways overflow.
- The database was left at clean defaults: **the custody ledger is empty, re-import your Excel from الرصيد الافتتاحي.** Do not re-run suites 2, 3, A, B, v3r1 afterwards.

## Short test list for you
1. شاشتي as keeper, driver, engineer: each sees its own buttons, no empty blocks.
2. Delivery: add 3 items; the basket is under the list; tap «+» on a row: chips popup appears and rows do not move.
3. Projects → a project → الهيكل: set floors, «نفس العدد لكل الطوابق», save; reopen; try removing an apartment that has custody.
4. Create a new project with 6 floors × 3: 18 apartments appear numbered 101…603.
5. Customers → رابط البوابة: generate, see the QR, print; pick a project, open the sheets, print one apartment.
6. Dashboard: tap each number in the transport card; compare the count with the list.
7. A notification about a shipment or a request: use the button inside it.
8. The bottom bar shows red counters (tasks, notifications) and they update when a notification arrives.
