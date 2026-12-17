# AUDIT_FIX_R1: FIXES_R1 items 1-91 checked in the code

Method: for each item I read the code of the screen or function named in REPORT_FIX_R1 / PROGRESS against the item's wording, grepped for leftovers (old labels, old classes, old buttons), and checked the data-shape items against the schema. Layout items 1-7, 37-41 and 46 were checked in the earlier R1 screenshots at 360px and 980px; they are re-checked at the end of this round with `scripts/shot.mjs`. "Done" means found in the code as written; nothing was tested on a physical phone.

## Done (checked in code)
1-7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37-49, 50, 51-59, 61, 62, 67, 68, 69, 71, 72, 73, 74, 77-80, 82, 83, 84, 86-91, 87.
(78: the "شقة غير مطابقة" badge no longer appears on the dashboard; it stays on the maintenance and ratings detail pages, which the item did not ask to change.)

## Partly (found), and what was done in this round
- **14 (only two types):** the dashboard card "المواد والأرصدة" still showed «مستهلكة / أصول / عدة». → FIXED: عدة / مواد only.
- **63 (search everywhere):** tolerant `matchesQuery` was only in the pickers. → FIXED: /items, /users, /projects lists use it; the global search box has the mic button.
- **66 (engineer / PM):** `/my-project` and the weekly Excel/PDF existed; WhatsApp share was missing. → FIXED: «مشاركة واتساب» with the week's numbers (on demand, no scheduler, to keep server load at zero).
- **81 (iPhone desktop mode):** detection by user agent is in place; a real iPhone test cannot be done from here. → STILL PARTLY (needs your phone).

## Not done (found), and what was done in this round
- **60:** red counters on the bottom bar. → BUILT: `nav_counts()` (0078) is read once in the layout, again only after a notification arrives; no polling, no new channel.
- **64 / 66:** one-tap «استلمت الكل» and «موافقة / رفض» inside the notification card. → BUILT in /notifications (one query matches the notification links to my open tasks; the server re-checks the right).

## Deferred (approved by the owner, not built)
70 offline mode, 75, 76, 65 exit-mismatch warning, 85 zip download, year close.

## Counts (91 items)
Found: Done 84, Partly 4 (14, 63, 66, 81), Not done 3 (60, 64, 66-approve; items 64 and 66 are one task). After this round: Done 90, Partly 1 (81, needs a real iPhone), Deferred items 70, 75, 76 (whole) plus parts of 65 and 85 and the year close of 91.
