# CHANGES V2 — owner's change requests after full testing

Approved by the owner. Where this differs from BUILD_PLAN.md, THIS FILE WINS. Merge it into BUILD_PLAN.md as "Phase 13: V2 changes" (batches A, B, C) and record decisions.
UI text stays Arabic. The main principle of V2: **simple, mobile-first, fewer taps, nothing cluttered.**
Context: 1–2 people (admin/office) use a laptop/PC; ALL other users use a phone.

Build ALL of it in one run, in the order A → B → C, without stopping between batches. After each batch: build, lint, typecheck, rls:check, a short e2e for that batch, commit and update PROGRESS.md (so work is never lost if the session stops), then continue to the next batch. After batch C: rerun ALL e2e suites (full regression of every flow from phases 1–9), then stop with ONE combined test list.

---

## Batch A — Layout, menus, home screens, dashboard, settings

### A1. Mobile-first redesign (highest priority)
- Every screen is designed for the phone first: icon sizes, spacing, font sizes balanced (not too big, not too small), clean and distinctive. Follow DESIGN.md but tune for phones.
- Admin pages: well ordered, correct sizes on desktop. On a phone, the admin can choose in حسابي: "عرض الهاتف" (mobile layout) or "عرض سطح المكتب" (desktop-like layout, zoomable). Default: mobile layout.
- A clear **back button** (رجوع للخطوة السابقة) at the top of every page and every multi-step flow, for every user.

### A1b. Follow the reference designs much more closely (design-refs/)
The owner says the built screens drifted too far from the 5 images in design-refs/. They are not to be copied pixel for pixel, but their **structure, components and feel must be clearly visible** in the result. Before redesigning each screen below: open its reference image, list the differences between the current screen (screenshot) and the reference, then apply them. Fix the reference's text mistakes, but keep its layout ideas.

**Shared patterns (all roles)**
- Header: avatar + full name + role + a small status pill (e.g. "متصل" / "ميداني - متاح"), bell with a red dot and count. Company logo/name in the admin header.
- Cards with soft borders, clear titles with an icon, status pills (بانتظار التأكيد yellow, تم الاستلام green, فحص وتأكيد grey, عاجل red).
- One wide final action button at the bottom of each flow + a grey explanation line under it ("سيتم إرسال إشعار فوري للسائق فلان", "لن تُغلق المهمة من حسابك حتى يضغط المستلم استلمت").
- Mobile bottom bar with 4 icons and labels, active one highlighted with a top line.

**Warehouse keeper (05-warehouse-desktop.jpg)**
- 4 big colored action tiles at the top (blue استلام بضاعة، green تسليم بضاعة، red إبلاغ عن تلف أو فقدان، orange استلام فائض مرتجع); 2×2 on phone.
- The delivery form as one card: المستلم + المشروع المستهدف side by side, then the item check-list table (اسم المادة، النوع والشكل، المقاس، الكمية، الوحدة، الحالة، اختيار), notes, one wide button.
- A side panel (below on phone): "العهدة الحالية بالمستودع" and "آخر الحركات المعلقة" (e.g. "بانتظار تأكيد السائق أحمد: 4 أصناف").

**Driver (03-driver-mobile.jpg)**
- A highlighted banner card at the top: "شحنات معلقة في عهدتي (N مهمة جارية)" with an arrow to open them.
- The current transfer card: from → to with two pins and a dotted line, time, status pill "قيد النقل / معلق في عهدتك".
- "قائمة المواد للتأكيد والتسليم": checkbox rows "اسم المادة - الكمية الوحدة - الحالة" with the condition in green/red.
- Two big choice buttons "سليم" / "فيه ملاحظة / نقص", then the final recipient dropdown, "إرفاق صورة الإثبات (اختياري)", and the wide navy button "تسليم وتأكيد الإرسال (سلّمت لفلان)".

**Maintenance technician (01-maintenance-mobile.jpg)**
- Top task card with a yellow header strip "مهمة صيانة جارية - معلقة", apartment and project in large text, customer + request type, red "عاجل" pill, and "ملاحظة المدير".
- A vertical numbered stepper (1 الوصول للموقع، 2 المواد المستخدمة، 3 توثيق العمل بالصور قبل/بعد، 4 تقرير العمل). A done step turns green with its time.
- Before/after photos as two side-by-side tiles with thumbnails and a camera icon.
- Wide green button "تم إنجاز الصيانة - إنهاء العملية" + the explanation line.

**Admin dashboard (04-admin-dashboard.jpg)**
- Top row of 5 KPI cards: label, big number in its status color, icon in a soft colored square (الطلبات المعلقة، الحالات الحرجة/تجاوز الاستهلاك، مهام الصيانة الجارية، طلبات بانتظار الاعتماد، تقييمات الزبائن %).
- Export buttons (PDF / Excel) at the top of the dashboard.
- Two-column sections: "نبض الشركة - الحركات اللحظية" (icon tile + sentence + time + status pill) next to "تنبيهات تجاوز الاستهلاك" (red and yellow alert cards).
- "طلبات بانتظار الاعتماد الإجباري" table with تفاصيل / إعادة إرسال / اعتماد وإغلاق buttons, next to "متابعة التقييم" stepper (4 stages with check marks).
- All of this stays customizable (A4).

**Engineer (02-engineer-tablet.jpg)**
- Material request form in one row: apartment/floor, item, quantity with "الحد المتوقع للشقة: 65 ربطة" under it, and the live color indicator next to it with the red warning text when exceeded.
- "العهدة المعلقة بالشقق" table with إرجاع فائض / إنهاء العملية buttons per row.
- A side card "إرجاع فائض المواد إلى المستودع" that shows "الاستهلاك الفعلي المحسوب" live in its color.
- "تقييم الاستهلاك النهائي للشقق": colored apartment cards (green/red) with the consumed quantity.

### A2. Personal home screen for every user ("شاشتي")
- After login, every user lands directly on ONE personal page that shows everything waiting for him: assigned tasks, pending receipts/handovers, messages from the admin, evaluations to fill, updates, alerts. Sections ordered by urgency, each with a count and color.
- Admin home = the monitoring dashboard (اللوحة) — watch and control everything.
- The menu is no longer the landing page.

### A3. Full control of the side menu and "المزيد"
- The admin controls, from settings (per role and per user, and for his own menu): show/hide, order (drag and drop, simpler than ▲▼), and placement (main menu / المزيد / hidden) of every item.
- Redesign المزيد: clean, uncluttered, only what the user needs; admin chooses what appears there.

### A4. Dashboard customization
- Per user (and admin sets defaults per role): show/hide each card, drag to reorder, collapse a card, and move rarely-used cards to the bottom. Saved per user.

### A5. Rename any label
- Settings tab "التسميات": the admin can rename screen names, menu items, card titles and section names (e.g. "تقييمات الشقق", "تقييمات الصيانة", "الرصيد الافتتاحي"). Stored as label overrides; default labels are kept for reset.

### A6. Settings page fixes
- BUG: in number inputs (durations etc.) the numbers overlap the labels. Fix layout on phone and desktop.
- Lists in settings get an "إضافة" button so the admin can add his own entries (e.g. more durations/operation types, problem types, groups, units).
- Every settings tab and section gets a one-line explanation: what it does and which screens it affects.

---

## Batch B — Materials, tools, groups, receive/deliver, external parties, imports, rules

### B1. Groups (مجموعات) for materials and tools
- Admin creates/edits groups: e.g. طوبار، خشب، حجر، حديد، كهرباء، صحية (editable list).
- Every item belongs to a group and has a class: مواد (consumable) / عدة (tool) / أصل (asset).
- Add items manually or by Excel into any group. The admin can edit ANY field of any item (name, group, class, unit, balance via a correction movement with reason).
- Changing an item's class keeps its unit.
- Units list (editable, seeded): متر، حبة، زوج، كرتونة، ربع كرتونة، نص كرتونة، ربطة، لفة، لوح، طقم.

### B2. New item picker for receive and deliver (warehouse AND every receiver)
- Two modes, switchable at the top:
  1. **بحث**: search box with instant results (as now, faster).
  2. **قائمة اختيار (Check-list)**: first choose a filter عدة / مواد / الكل, then a group (tiles). The group opens a full list of items, each with a checkbox. Ticking an item reveals a small row: quantity (+ / − and typing) and condition buttons (جديد / مستعمل / تالف).
- The user can switch groups and keep selecting; all selections are kept in one basket (with a count badge) until he confirms. No forced order of steps.
- The confirm screen shows the basket grouped, editable, then one button.
- Same picker for: استلام بضاعة، تسليم بضاعة، استلام فائض، and the receiver's check-list (receivers also set condition per line).
- Must be very easy for non-technical users on a phone: big targets, few taps, no clutter.

### B3. Quantity limits are a setting
- Setting "منع التسليم بأكثر من الرصيد": on/off (default OFF as the owner asked).
- When OFF: allow delivering more than the recorded balance, show a yellow warning "الكمية أكبر من الرصيد المسجّل", and record the difference so the balance never silently goes wrong (negative balance shown in red in الأرصدة, and visible to the admin).
- "سلّمت" also lets the giver set the condition per line.

### B4. External parties (الجهات الخارجية) — fuller handling
- External parties (suppliers, contractors, any source) are managed in their own page: name, type, phone, notes.
- Any authorized receiver can choose "استلمت من جهة خارجية" → pick the party → pick items with the picker → confirm. No request or approval needed: the items go straight into his custody, and the admin is notified.
- If an item does not exist, the receiver (or giver) can add it on the spot: free name, group, unit, quantity, condition. It is created as "مادة جديدة — بانتظار مراجعة الأدمن" and is usable immediately.
- Admin gets a clean review list of new items: approve, rename, or merge with an existing item (merging moves all its balances and history). Nothing breaks for anyone.

### B5. Flexible Excel import (replaces the fixed-layout-only opening import; keep the fixed layout as one supported format)
- "استيراد من Excel" works with files that are NOT perfectly organized:
  1. Upload any .xlsx, choose the sheet.
  2. Map columns by picking from dropdowns: اسم المادة، العدد، الوحدة، الحالة، المجموعة، النوع، المسؤول/الحائز (optional), المشروع (optional).
  3. If there is no holder column, choose one holder (person/warehouse/project) for the whole file.
  4. Preview with errors in red, unknown units/groups to map, duplicates flagged.
  5. Confirm. Reversible like today.
- **Reconciliation**: when the file has a total column (المجموع), compare the imported total per item with it and show any difference in red before confirming.
- The admin then assigns custody/permissions from the admin pages as needed.

### B6. Consumption rules in plain numbers
- Rules are per item (and apartment type or floor), entered as numbers, not percentages: expected quantity, green up to N, yellow up to M, red above M. Large numbers allowed. Simple form.
- Items that do not exist yet can be created from the rule form (same "new item" flow).

---

## Batch C — Notifications, messages, WhatsApp, session, exports

### C1. Notifications
- Always up to date (Realtime) for every user; after refresh the latest state shows.
- **Sound on EVERY notification, for every account**, not only for certain categories: any new notification alerts the user immediately with a sound (in-app while open, and with Web Push on the phone).
- Each user has a **mute (كتم)** switch in حسابي and on the bell, to silence sounds when he wants. Default: sound ON for everyone.
- Clear colors and categories, correctly ordered: تقييمات، طلبات، اعتماد، تلف، فاقد، فورم تقييم موظف، رسائل، استلام/تسليم... each with its own color and icon; filter by category.

### C2. Admin messages
- The admin can send a free message (separate from evaluations) to one employee, several, a role, or everyone, and choose importance: عادي / مهم / عاجل. It appears in the receiver's notifications and on his home screen; عاجل uses sound and push. Read receipts for the admin.

### C3. WhatsApp share
- A "إرسال عبر واتساب" button on important items (tickets, receipts, requests, rating links, messages, reports). It opens WhatsApp with a ready Arabic message and link (wa.me, no paid API).

### C4. Stay signed in
- Login once per device: the session persists (long-lived, auto refresh). The user is asked to log in again only if he signs out, his password is changed, or his account is stopped by the admin (already supported: revoke sessions). After login, go straight to the user's home screen (A2).

### C5. Excel export of ratings
- **تقييمات الشقق**: one "تصدير Excel" button exports ALL apartment ratings into one tidy file: one row per rating, columns: التاريخ، اسم الزبون، الهاتف، المشروع، رقم الشقة، العنوان، راضٍ/غير راضٍ، one column per question, الملاحظات. Each rating appears exactly once (no duplicates). Every export produces the complete, up-to-date file.
- **تقييمات الصيانة**: a separate file with the same rules, plus: رقم التذكرة، اسم الفني الذي قام بالصيانة، تاريخ الإنجاز.
- Optional filters (date range, project) before export; default = all.

---

## Final step — full regression
After batch C: rerun every e2e suite from phases 1–9 plus the new ones, fix any break, and walk the full real-life scenario: import → receive → deliver to driver → partial → handover to engineer → request (yellow → approval) → consume/return/close → incident → portal maintenance → assign → technician steps → rating → evaluation cycle → dashboard/History/audit → admin message → WhatsApp → exports. Report results.
