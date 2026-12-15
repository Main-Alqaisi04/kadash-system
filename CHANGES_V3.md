# CHANGES V3 — owner's approved change list (overrides earlier plans where they differ)

This file has 3 rounds. **Build ONLY the round named in my prompt.** Each round is planned, approved, built, tested and committed before the next one starts.

---

## 0. Rules for EVERY round (read first)

### 0.1 Simplicity — the users are workers who are not used to technology
- Big touch targets (min 48px), big readable font (16px+ body), generous spacing, calm colours.
- Every button = icon + word. Plain Arabic words, no technical terms.
- ONE main action per screen. Cards instead of tables on phone.
- Colour is never alone: every status has colour + icon + word (sunlight, colour-blind users).
- Use the frontend-design plugin. For every changed screen ask: "would a worker who does not know technology understand this at first glance?"
- Mobile first. Check every changed screen at 360px width (cheap Android phone).

### 0.2 Speed — must be fast on any device, not only the admin's iPhone
- Target: every page usable in < 2 s on a mid-range Android on 4G. Measure with a production build (`npm run build && npm start`), never with `npm run dev`.
- One request per screen where possible (RPC/view), indexes on columns we filter/search by.
- Lists: first 50 rows, load more on scroll.
- Static lists (items, units, groups, projects, warehouses) loaded once and cached.
- Heavy libraries (Excel, PDF, charts, audio recording) loaded only when used.
- Photos compressed on the phone before upload (~300 KB), thumbnails in lists.
- Realtime only for the bell and the open screen, not on every page.
- Each role loads only its own data.

### 0.3 Input
- Accept Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) everywhere a number is typed; treat them like 0–9.
- Quantity fields open the numeric keypad (inputmode="numeric").

### 0.4 Testing protocol (end of every round)
1. build, lint, typecheck, rls:check, all e2e suites. Suites must leave the database in the default state even after a crash.
2. Import `data/custody_sample.xlsx` yourself on the TEST database so screens are tested with real data.
3. Walk the round's full scenario by role and take phone-size (360px) screenshots of every step into `scripts/shots/V3-R<n>/`. List them in the report.
4. At the end, return the test database to clean defaults (empty ledger, seed accounts, password Demo-2026!). I will import the file again myself.
5. Commit, update PROGRESS.md and BUILD_PLAN.md decisions, stop once with one short report + one test list for me.

### 0.5 Timezone
Default timezone is **Asia/Amman** (change from Asia/Riyadh everywhere).

---

## ROUND 1 — Core: delivery & receipt, pickers, warehouses, simplicity

### R1-A. Delivery and receipt
1. **No approval on delivery.** A delivery goes straight to the receiver with a notification. Find why approval is being requested although approvals default to off, and fix it. Approval stays an optional setting per operation type (default off). The **admin still sees every operation** (live feed + history) for monitoring only.
2. **Three states for every transfer**, each with colour + icon + word:
   - **بالطريق (in transit):** custody is still on the sender.
   - **مستلمة (received):** custody moved to the receiver.
   - **ناقصة (short):** receiver confirmed less; the difference **stays on the sender's custody**.
3. **Shortages.** Admin gets an alert "يوجد مواد ناقصة" with sender, receiver, item, missing quantity. A dedicated shortages list (also a card on the admin dashboard). Admin closes each shortage with one of two actions: **"انوجدت"** (found and delivered) or **"فقدان على فلان"** (recorded as loss on that person). Shortages export to Excel.
4. **Delivery screen (keeper / warehouse manager / anyone delivering):** shows **ALL items and tools** by group with the available balance next to each. Zero-balance items are shown greyed with a warning, never hidden. Target project/warehouse is **selectable** (not read-only from the receiver).
5. **Receipt screen (receiver):** the notification opens the **full list** (name, quantity, unit, condition).
   - Big clear button **"استلام الكل"** — one tap finishes.
   - Button **"تعديل"** — opens the list editable: lower a quantity, change condition, remove a line.
   - Receiver can never enter more than was sent. Receiver can **reject the whole shipment**.
6. **Cancel:** the sender can cancel a transfer while it is still in transit.
7. **Reverse a confirmed transfer** (sent to the wrong person): creates a reverse movement, recorded in history.
8. **Custody chain:** custody moves person → person and always stays recorded on the last confirmed holder until it returns to a warehouse.
9. **"استلام بضاعة" in the warehouse = return of custody from ANY person** (not fixed to the main warehouse): choose the person → see their custody → choose what came back.
10. **No automatic reminders** for transfers in transit.

### R1-B. Material requests
11. Request screen shows **ALL items and tools** by group (same picker as everywhere).
12. Location is **optional**: one list of projects; tapping a project shows **its floors only**. No apartment step.
13. **When a request reaches the warehouse:** open a full delivery screen pre-filled with the requested items — edit quantities, remove/add items, and choose **who to deliver to**: a driver, the requester directly, or any other person. A driver can then hand over to the requester or someone else.

### R1-C. Multiple warehouses
14. Warehouse types: **main warehouse** and **project warehouses**.
15. Each warehouse has one or more responsible people; one person can be responsible for several warehouses (main + project). A third person can hold a project warehouse.
16. Every warehouse screen knows **which warehouse** it is working on; balances are per warehouse. Migrate the existing single main warehouse safely.

### R1-D. Tools
17. A tool = custom name + quantity + condition **مستعمل** (default) or **تالف**.
18. On every confirm (receive/deliver/return) that includes tools: a reminder "هل تأكدت إذا في عدة تالفة؟" with a button **"بلّغ عن تلف"** that opens the camera directly.

### R1-E. One item picker for the whole system
Used identically in delivery, receipt edit, request, return, maintenance materials:
19. Step 1: three big tiles with icons **الكل / عدة / مواد**.
20. Step 2: groups as big tiles with an icon per group.
21. Step 3: items as big cards: name, balance, big **+ / −** buttons (typing optional), condition as 3 coloured buttons (جديد / مستعمل / تالف).
22. Search box always available.
23. **Recent items** appear first. **"كرّر آخر عملية"** (same items to same person) in one tap.
24. **Ready kits (قوائم جاهزة):** admin creates a named list (e.g. "طقم حمام" = 12 items); anyone can add a kit in one tap and then adjust.
25. Clear basket bar at the bottom with item count and a big **"التالي"** button.
26. **Summary before sending:** "رح تسلّم 5 أصناف لفلان" with big confirm / back buttons.
27. **Success screen:** big ✓ and a light sound after every operation.
28. The system **remembers the last chosen** project / warehouse / person per user.

### R1-F. One person picker
29. Same person picker everywhere: search + grouped by role, shows avatar/name/role.

### R1-G. Admin dashboard — simplify
30. Default layout:
   - Top: **4 numbers only** "شو بدو انتباهك هلأ": shortages, in transit, urgent maintenance, new requests.
   - Below: one list **"بحاجة لإجراء"**; each row has a button that opens the exact item.
   - **نبض الشركة** collapsed by default.
   - Evaluations, consumption alerts, reports move to their own pages, linked from the dashboard.
   - Customisation (A4 of V2) stays, but the **default is simple**.

### R1-H. Notifications — simplify
31. Each notification is a small card with 4 things only: **what** (تسليم مواد / نقص / صيانة عاجلة...), **from whom**, **about what** (project or item), **when**.
32. **One tap opens the exact thing** (the transfer, the ticket...), not a general page.
33. Colour + icon per type. Simple filter: الكل / غير المقروء. Sound + mute stay as in V2.

### R1-I. Comfort
34. **Font size** per user in حسابي: عادي / كبير / كبير جداً.
35. **Install as app** prompt with a short picture guide (Android + iPhone).

### R1-K. Login page and branding (admin only)
36a. **Login page bug:** the show/hide password eye icon sits on top of the typed text. Fix it for RTL: put the icon inside the field on the left (end) side with padding so the text never goes under it, or a cleaner equivalent. Check at 360px and on desktop, with Arabic and Latin passwords.
36b. **Company logo:** admin can upload, change and remove the company logo from settings. It is used everywhere the logo appears: login page, header, customer portal, PDFs and the installed-app icon where possible.
36c. **System name:** admin can change the system name (login page, header, browser tab title, installed-app name, PDFs). Default stays the current name.
36d. Only the admin can change the logo and name.

### R1-J. Open items from V2
36. Find the cause of the e2e phase B flake (null id crash) and fix it.
37. Timezone Asia/Amman (0.5).

**Round 1 scenario to walk and screenshot:** engineer requests items (project → floor) → keeper edits the request and delivers to a driver → driver receives with "استلام الكل" → driver delivers to the engineer → engineer uses "تعديل" and confirms one item short → shortage stays on the driver and admin gets the alert → admin closes it ("انوجدت" once, "فقدان على فلان" once) → a tool reported damaged with a photo → return of custody from a person to the main warehouse → a project warehouse with its own keeper → one transfer cancelled in transit and one confirmed transfer reversed.

---

## ROUND 2 — Administration, maintenance, field work

### R2-A. Users
38. Easier add; drag a person onto a manager's team.
39. **Multiple roles** per person; permissions and menus = union of the roles.
40. **Multiple direct managers**; any of them can evaluate the person.
41. **Multiple departments**; linked projects chosen freely.
42. Existing users migrate automatically without losing anything.
43a. **Self-registration for new employees.** Login page gets a clear button **"تسجيل موظف جديد"**. The form asks: full name, username, password, phone (optional).
   - Username and password have **no rules**: Arabic letters, spaces and any characters are accepted. (Owner choice. Internally map the username to a safe auth identifier; never put Arabic into the auth email directly.)
   - The new account is **pending**: no role, no permissions, no data. On login it only sees a waiting screen "طلبك بانتظار موافقة الإدارة".
   - Admin gets a notification and a **"طلبات التسجيل"** list (also a number on the dashboard): approve while choosing roles / managers / departments / projects / warehouses in the same screen, or reject.
   - Keep Supabase public sign-up **disabled**; registration goes through our own server action with rate limiting (and Turnstile when keys exist) so it cannot be abused.
   - The admin can still create users directly as before.
43. **Clearance (إخلاء طرف):** a user with custody cannot be deactivated; the system shows what they hold and transfers it to another person in one tap.

### R2-B. Admin security
44. Admin account: a code by **email** when signing in from a new device (needs a real email on the admin account), and lock after 5 wrong attempts.

### R2-C. Login for workers
45. Username + password stays.
46. **WhatsApp login link:** admin enters the worker's phone number, the system makes a one-time sign-in link and opens a wa.me share to that number; the worker taps it once and stays signed in on that device.

### R2-D. Import and warehouse board
47. **Before import:** choose tools or materials, and a group or "بدون مجموعة".
48. **After import:** a sorting screen — tick items, put them into a group; they disappear from the list; the rest stay until done.
49. **Warehouse board:** ALL items with search and group filter; open any item to edit its data; change a quantity only as a **correction movement with a mandatory reason**.
50. **Stocktake (جرد):** keeper counts what is physically there, the system shows differences, each difference is closed as a correction with a reason.

### R2-E. Customer portal and maintenance
51. Keep the single public link. Add a **fixed QR per apartment** that pre-fills project + apartment; printable; never changes.
52. **Multiple photos** per request; whoever receives the request taps a photo to see it full screen and clear. Test this.
53. Technician materials: from his own custody, and if something is missing he requests it from the warehouse for that task.
54. **Apartment handover date + warranty period**; each maintenance request shows automatically "ضمن الكفالة" or "خارج الكفالة".
55. **Pre-handover snag list:** engineer records apartment defects with photos and follows them until fixed.

### R2-F. Evaluation
56. Manual sending stays. Admin can also set an automatic schedule (e.g. every month / every 3 months); the whole cycle then runs without the admin.

### R2-G. Photos and voice
57. A photo button in: damage/loss report, short or damaged receipt, maintenance before/after, driver delivery proof. **All optional**, multiple photos allowed.
58. **Voice note** instead of typing anywhere there is a notes field (most important for driver, technician, guard).

### R2-H. Weak internet
59. Clear message when there is no internet.
60. What the worker selected in receipt/delivery is **kept**, and **sent automatically** when the connection returns, without duplicating the operation (idempotency key).

---

## ROUND 3 — Reports, printing, backups

### R3-A. Print and export
61. **Every list** can be printed / exported to **Excel or PDF**.
62. Choose what to export: all, tools, materials, employee evaluations, customer ratings, etc.
63. **Single record print** (one customer, one employee, one apartment, one transfer) from a print button inside its page.

### R3-B. Monthly reports (short, 1–2 pages, clear numbers and colours)
64. Company monthly report: losses and shortages (how much, on whom, what was closed); consumption per project and apartments over the limit; main alerts of the month; employees by rating (ممتاز / جيد / ضعيف); customers and maintenance (requests, average completion time, satisfaction).
65. Monthly report per project.

### R3-C. Other
66. **Old custody report:** what has been with each person longer than a period I choose (a report, not a reminder).
67. **Project close:** a project cannot close until all its custody is returned or recorded.
68. **Weekly Excel backup** of all custody and stock, downloadable by the admin (email delivery later if we add an email service).
69. **Picture guide per role:** shows on a worker's first login and from a "مساعدة" button.
70. **Prices:** build the feature but keep it **switched off**. When switched on it is **admin only**: cost per apartment and project, value of shortages in JOD.
71. **Large-data test:** fill thousands of fake transfers on the test database, check lists stay fast, then delete them.

### Not now
- AI (phase 10): after launch.
- Automatic WhatsApp messages from the company number: a later phase. Share buttons stay.
- Supabase MCP plugin: not allowed.
