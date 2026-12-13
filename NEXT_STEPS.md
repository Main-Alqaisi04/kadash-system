# الخطوات المتبقية — برومتات جاهزة لكل مرحلة

## طريقة العمل لكل مرحلة (توفّر الاستخدام)

1. بترمنال Claude Code: اكتب `/clear`
2. (اختياري للتوفير) اكتب `/model sonnet` — أرخص بكثير بالاستخدام، ومناسب للتنفيذ.
3. Shift+Tab لحد ما يصير **plan mode on**
4. الصق برومت المرحلة من تحت.
5. اقرأ الخطة المختصرة، ووافق بـ **Yes, and auto-accept edits**.
6. لما يوقف: جرّب الخطوات اللي بيعطيك ياها. إذا كله تمام → المرحلة اللي بعدها.
7. إذا وقف بسبب حدود الاستخدام: استنى الوقت اللي بيقوله، وبعدين اكتب `continue from PROGRESS.md`.

قبل كل تجربة: إذا `npm run dev` حكى "port in use"، اكتب `taskkill /F /IM node.exe` وبعدين `npm run dev`.

---

## القاعدة المشتركة (موجودة داخل كل برومت)

"Keep the plan short (max 40 lines). Only test what this phase changed: do not rerun all earlier e2e flows or take screenshots of every page, run the phase's own checks plus build, lint and rls:check. Then commit, update PROGRESS.md and stop with a short Arabic-friendly test list for me."

---

## المرحلة 3 — المستودع والسائق والتسليم

```
Read CLAUDE.md, PROGRESS.md and BUILD_PLAN.md. Phase 2 is done and the custody file is imported.
Plan and build Phase 3 (warehouse, driver and custody handovers) exactly as BUILD_PLAN.md says, on top of the existing custody ledger. Include: receive into warehouse, deliver with check-list, driver accepts fully/partially/rejects, "سلّمت لفلان" chains, automatic shortage report to "فاقد قيد التحقيق", task stays open until the next party confirms, "إنهاء العملية", return of surplus, admin correction and custody transfer, the receipt PDF after every confirmed handover, and fill the النقل والسائقين، المستودع، العهدة dashboard cards with real numbers.
Keep the plan short (max 40 lines). Only test what this phase changed: do not rerun all earlier e2e flows or take screenshots of every page; run this phase's checks plus build, lint and rls:check. Then commit, update PROGRESS.md and stop with a short test list for me.
```

## المرحلتان 4 و5 — البلاغات وضوابط الهدر

```
Read CLAUDE.md, PROGRESS.md and BUILD_PLAN.md. Phase 3 is done.
Plan and build Phases 4 and 5 together as BUILD_PLAN.md says: quick damage/loss report with photo (setting), incident list and closing; consumption rules per item × apartment type, material requests with the live color indicator, approval only for yellow/red (setting), surplus return, final consumption with SPEC formula (damaged and lost shown separately), comparison of similar apartments. Consumption controls apply to consumable items only. Fill the البلاغات and المشاريع والشقق (waste colors) dashboard cards.
Keep the plan short (max 40 lines). Only test what these phases changed; run their checks plus build, lint and rls:check. Then commit, update PROGRESS.md and stop with a short test list for me.
```

## المرحلتان 6 و11 — الصيانة وبوابة الزبون

```
Read CLAUDE.md, PROGRESS.md and BUILD_PLAN.md. Phases 4 and 5 are done.
Plan and build Phases 6 and 11 together as BUILD_PLAN.md says: the single public portal link with two options (apartment rating and maintenance request, with name, phone, project, apartment number, approximate address, problem type, description, photos), bot check and daily limit, ticket number and tracking page, apartment matching with "شقة غير مطابقة"; the admin pages تقييمات الشقق and طلبات صيانة الزبائن; the maintenance manager inbox and assignment (maintenance staff or all employees); the technician's 4-step task screen with required before/after photos; the per-ticket maintenance rating link. Fill the الصيانة and الزبائن dashboard cards.
Keep the plan short (max 40 lines). Only test what these phases changed; run their checks plus build, lint and rls:check. Then commit, update PROGRESS.md and stop with a short test list for me.
```

## المرحلة 7 — التقييم التبادلي

```
Read CLAUDE.md, PROGRESS.md and BUILD_PLAN.md. Phases 6 and 11 are done.
Plan and build Phase 7 as BUILD_PLAN.md says: form builder (items, weights, scale, colors, stage), send to all employees / all managers / everyone / specific people with exclusions, cycles with dates, self 1 → manager 1 → self 2 → manager 2 without erasing stage 1, results with color and PDF/Excel export. Fill the التقييم dashboard card.
Keep the plan short (max 40 lines). Only test what this phase changed; run its checks plus build, lint and rls:check. Then commit, update PROGRESS.md and stop with a short test list for me.
```

## المرحلتان 8 و9 — الإشعارات والـ History واللوحة

```
Read CLAUDE.md, PROGRESS.md and BUILD_PLAN.md. Phase 7 is done.
Plan and build Phases 8 and 9 together as BUILD_PLAN.md says: in-app notifications and Web Push, urgent vs quiet rules and quiet hours, the 15-minute overdue check with pg_cron, mandatory approvals before closing, auto move to History with search, PDF/Excel export and archiving, resend of any notification or task, the top numbers and live event feed on the dashboard, the manager's فريقي page with bulk approval, and "الدخول كهذا المستخدم" with a red bar and audit.
Keep the plan short (max 40 lines). Only test what these phases changed; run their checks plus build, lint and rls:check. Then commit, update PROGRESS.md and stop with a short test list for me.
```

## المرحلة 10 — الذكاء الاصطناعي (اختيارية — ممكن تأجيلها)

```
Read CLAUDE.md, PROGRESS.md and BUILD_PLAN.md. Build Phase 10 (optional AI, off by default) exactly as BUILD_PLAN.md says. Keep it small. Test only this phase, commit and stop.
```

## المرحلة 12 — النشر على السب دومين

```
Read CLAUDE.md, PROGRESS.md and BUILD_PLAN.md. All feature phases are done.
Plan Phase 12 (deployment) and guide me step by step, click by click: final RLS review, remove demo data and demo accounts, create the first real admin account, deploy to Vercel, connect the company subdomain (tell me exactly what CNAME to add), enable daily backups, and write a one-page user guide per role in docs/. Stop before anything that needs my accounts and tell me exactly what to do.
```

---

## اللي بتحتاجه من الشركة فقط وقت التشغيل الحقيقي (المرحلة 12)

- قائمة الموظفين: الاسم، الدور، المدير المباشر، المشروع.
- قائمة المشاريع والمباني والطوابق والشقق ونماذجها.
- ملف العهدة المحدّث (نفس شكل الملف الحالي).
- (اختياري) قائمة المواد المستهلكة والكميات المتوقعة لكل نموذج شقة، للضوابط.
- اسم السب دومين، واللوجو.

كل شي غير هيك بيبنيه Claude Code من الخطة الموجودة، وبيجرّبه على بيانات تجريبية.
