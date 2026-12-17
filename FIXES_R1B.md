# Fixes after testing the FIXES_R1 build (owner's phone test, 17 Dec)

## 0. FIRST: audit FIXES_R1 (the owner does not remember everything he asked)
- Go through **every item 1–91 of FIXES_R1.md** and check in the code and on screen (360px phone + desktop-site) that it is really done as written. Write `AUDIT_FIX_R1.md`: one line per item = Done / Partly (what is missing) / Not done / Deferred (approved).
- Build everything that is Partly or Not done, except the approved deferrals: 70 offline, 75, 76, 65 exit-mismatch warning, 85 zip, year close.
- Also build these two that were skipped, in a light way:
  - **Red counters on the bottom bar (FIXES_R1 item 60):** one cheap counts call when the layout loads, refreshed only when a realtime notification arrives. No polling.
  - **One-tap approve/reject inside the notification (FIXES_R1 item 66 / 64).**
- Same rules as FIXES_R1.md section 0 (small clean code, no extra server load).
- **Database:** it holds the owner's real imported data. Do NOT run e2e suites 2, 3, A, B, v3r1, do not reset, do not run the cleanup/demo wipe. Run typecheck, lint, build, rls:check, and the safe suites only; test writes inside a rolled-back transaction or on test rows you delete afterwards.

## New items from the phone test

Screenshots are in `bugs2/`. Same rules as FIXES_R1.md section 0 (small clean code, no extra server load). Never run the suites that empty the ledger (2, 3, A, B, v3r1) on this database: it holds the owner's real opening import.

1. **FIXED (c3ea6f0) —** **(bugs2/01) Opening balance import fails:** on /opening, choosing the company Excel file shows "تعذرت قراءة الملف. تأكد أنه ملف Excel صالح." The same kind of file imported fine on 15 Dec. **Confirmed: it also fails from the laptop browser**, so it is a code bug, not the phone. Find the cause (file read on phone: content type / .xls vs .xlsx / file picked from Drive or WhatsApp; or a change in the parser during FIXES_R1), fix it, and show a clearer Arabic message saying exactly what is wrong (wrong format, empty sheet, missing name column...). Test with data/custody_sample.xlsx (never commit it) from desktop and from an Android phone.

2. **FIXED (a5eb6bf, migration 0077) —** **Receive goods → from an employee: the person list is empty**, no employee can be chosen. The list must show all active employees (with search, recent people first), not only people who currently hold custody — the ledger may be empty or the custody data wrong. If the chosen person holds nothing, allow it anyway (same rule as item 90: small note, not a block).

3. **(bugs2/02) Basket position on the delivery page:** after adding an item, the basket ("السلة") appears ABOVE the item list (between search and the المتوفر/الكل toggle). Put the basket at the BOTTOM, just above the sticky "تسليم" button: recipient → search → المتوفر/الكل → item list → basket → تسليم. Same order on every delivery/receive/return page.
4. **(bugs2/02) Quantity chips break the row:** tapping "+" (or the quantity) on a basket row shows the chips 1 · 5 · 10 · الكل inside the row, the row grows and the −/qty/+ controls shift sideways (see the 3rd row vs the others). The owner LIKES the chips — keep them — but the row must never change size or move: show the chips in a small popup/bottom sheet under the row (or as one compact line that does not move the −/qty/+), and all rows keep the same alignment. Applies to the shared QtyStepper everywhere.
   - **Behaviour (owner):** tapping "+" adds 1 immediately (and "−" subtracts 1), every tap. The chips 1 · 5 · 10 · الكل do NOT replace that: they appear after the first tap (or on tapping the number) as a small popup, to jump quickly to a bigger amount; tapping a chip sets/adds that amount and closes the popup.

5. **"شاشتي" content per kind of employee** (owner decision; replaces the generic quick buttons of FIXES_R1 item 59 where they differ). شاشتي is everyone's one-place dashboard; specific pages stay in the menu for searching/details.
   - **Warehouse staff (all of them: warehouse manager, keeper, tools keeper...):** شاشتي includes the warehouse actions directly: تسليم بضاعة، استلام بضاعة (supplier / employee / warehouse)، إرجاع، material requests waiting for them, shipments to confirm.
   - **Driver:** all his actions in شاشتي (استلمت، سلّمت لفلان، إرجاع، طلب مواد، shipments بالطريق) but limited to **his own custody** only.
   - **All other employees:** شاشتي is a personal dashboard showing everything together: **تقييمي** (pending evaluation to fill / my latest result), **استلام** when custody is coming to them (with "استلمت الكل"), **تسليم/إرجاع** only if they hold custody, their custody summary, and their **tasks** (maintenance jobs, approvals, etc.).
   - Show a block only when it has something (no empty sections), compact cards, same size rules as the dashboard (FIXES_R1 item 79). Counters from one cheap query (rule 0).

6. **Admin dashboard "الأرقام العلوية" (top numbers):** the owner feels some numbers are not accurate. (a) Check every top number against the real data and fix wrong counts. (b) The admin chooses exactly which numbers appear there (from the tile library of FIXES_R1 item 80); default = only a few useful ones, not all.
7. **Transport / drivers section:** tapping a number or row (e.g. "استلم", "بالطريق") opens the warehouse board — wrong. It must open a clear detailed view of exactly what was tapped: the list of those shipments (from, to, driver, items, quantities, time, status), and tapping one opens its details. No jump to another unrelated page.
8. **Merge "الشقق" into "المشاريع":** remove the separate apartments section; apartments live inside each project.
   - Adding/editing a project: enter **number of floors** (e.g. 6) → floors appear below like the basket (طابق 1، طابق 2، ...); for each floor set **how many apartments** and the **apartment numbers** (auto-numbered, editable). Saved in the database.
   - Quick fill: "نفس العدد لكل الطوابق" (e.g. 3 per floor → 18 apartments, numbered automatically).
   - Existing apartments are migrated into this structure, nothing lost.
9. **Apartment "النموذج" field:** remove it; replace with an optional **المساحة (م²)** field.
10. **QR generation, two choices** (on the portal link page and on the project page):
    - **QR عام:** the same general portal link that already exists (customer picks project/apartment), just also offered as a printable QR. No new logic.
    - **حسب المشروع:** one permanent QR per apartment for the chosen project → printable sheets (e.g. 6 floors × 3 = 18 sheets), plus "print all".
    (Builds on FIXES_R1 item 67; keep links permanent.)
11. **LATER, not now (do not build):** a quantity-takeoff page per project (حساب الكميات: materials per project, e.g. rolls of cable, bundles...). Only make sure the project → floors → apartments structure of item 8 can support it later.
