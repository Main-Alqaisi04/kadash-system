# AUDIT_FIX_R1: FIXES_R1 items 1-91 checked in the code

Method: for each item I read the code of the screen or function named in REPORT_FIX_R1 / PROGRESS against the item's wording, grepped for leftovers (old labels, old classes, old buttons), and checked the data-shape items against the schema. Layout items 1-7, 37-41 and 46 were checked in the earlier R1 screenshots at 360px and 980px; they are re-checked at the end of this round with `scripts/shot.mjs`. "Done" means found in the code as written; nothing was tested on a physical phone.

## Done (checked in code)
1-7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37-49, 50, 51-59, 61, 62, 67, 68, 69, 71, 72, 73, 74, 77-80, 82, 83, 84, 86-91, 87.
(78: the "شقة غير مطابقة" badge no longer appears on the dashboard; it stays on the maintenance and ratings detail pages, which the item did not ask to change.)

## Partly
- **14 (only two types):** the dashboard card "المواد والأرصدة" still shows «مستهلكة / أصول / عدة» and counts `asset`. → build: show عدة / مواد only.
- **63 (search everywhere):** the Arabic-tolerant `matchesQuery` is used in the pickers, tools and "وين العدة؟" only. The lists on /items, /users, /projects and the global search box still use plain `includes` / `ilike`, and only the two pickers have the mic button. → build: use `matchesQuery` in those three lists, mic button in the global search.
- **66 (engineer / PM):** `/my-project` and the weekly Excel/PDF exist. Missing: «مشاركة واتساب» of the weekly report. One-tap approve is in item 64. → build: WhatsApp button (no scheduler; the item says "ready automatically", which stays on-demand for server load).
- **81 (iPhone desktop mode):** detection by user agent is in place; a real iPhone test cannot be done here.

## Not done
- **60:** red counters on the bottom bar. → build (step B1).
- **64:** tapping a notification opens the operation, but there is no action button inside the notification («استلمت الكل» / «موافقة»). → build (step B2).
- **66:** one-tap approve/reject inside the notification (same as 64). → build (step B2).

## Deferred (approved by the owner)
70 offline mode, 75, 76, 65 exit-mismatch warning, 85 zip download, year close.

## Counts
Done 79 (of 91; 6 more are listed under Partly/Not done), Partly 4, Not done 3 (60, 64, 66 approve), Deferred 6 (70, 75, 76, 65 mismatch, 85 zip, year close; these are parts of items, counted once each).
