# 05 — Current Live State & Data Notes (as of 2026-12-04)

## 1. Live Firestore (`hvedu-hyvong`) Snapshot

| Collection | Count | Notes |
|---|---|---|
| `users` | **15** | All 15 staff accounts have Firebase Auth UIDs matching Firestore doc IDs and all 15 have `phone` filled |
| `children` | **74** | 73 `studying` + 1 `paused` (`Hoàng Bảo Nam`). 60 matched existing profiles (kept Cloudinary avatars), 12 newly created with `avatar: ""` for teachers to upload, 2 untouched legacy profiles |
| `fields` | **17** | Original 16 fields + 17th field `Suy đoán tâm trí` (`suyDoanTamTriField01`) |
| `targets` | **954** | Exported to editable Excel workbook at `c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_Danh_Sach_Muc_Tieu.xlsx` (18 tabs: summary + 17 field sheets, Level dropdown `1`–`5`, no STT/ID columns — user plans to edit and bulk re-import later) |
| `interventions` | **4** | Support levels |
| `plans` | **0** | All 52 old plans were intentionally wiped on 2026-12-04 per user request |
| `planTasks` | **0** | All 458 old plan tasks were wiped together with plans |
| `reports` / `reportTasks` / `reportSaveds` | **0** | Clean slate |
| `comments` | **0** | All 18 old `KH` comments were wiped together with plans |
| `carts` | **18** | Existing target carts untouched |

---

## 2. Staff Roster & Manager Assignments

- **Admin (`role: "admin"`)**:
  1. `Nguyễn Yến Linh` (`AW0BWeeBTHMnGVsitvL9R77yvXw2`) — Giám đốc (`Hoanhaphyvong@gmail.com`)
  2. `Huỳnh Thị Mỹ Phúc` (`EKJ0O0hACDXHTBD0C5ufP6vUUm52`) — Currently still `role: "admin"` in DB (teaches **6** children, manages **53** children)
- **Teachers (`role: "teacher"`)**:
  - `Lê Thị Như Ngà` (`MycEBqXGIGYLgywLg1pGaYCYwrG3`) — Teaches **7** children, manages **21** children
  - Plus 12 other teachers (`Lê Thị Hồng Vân`, `Bùi Thị Hồng Thương`, `Vũ Thị Thu Uyên`, `Đỗ Thị Thanh Nhàn`, `Nguyễn Thị Thanh`, `Võ Thị Hoài`, `Võ Thanh Thuỷ`, `Phạm Thị Ngân`, `Nguyễn Thị Yến Nhi`, `Nguyễn Thị Hà Phương`, `Nguyễn Thị Phương`, `Nguyễn Thị Thu Hoà`)

---

## 3. Open Items / Data Anomalies to Confirm with User

1. **`Huỳnh Thị Mỹ Phúc` role**: Currently `role: "admin"` from the legacy backup, while in the center's Word sheet her position is `Giáo viên` and she is assigned as Manager of 53 kids. Ask/confirm before switching her `role` from `"admin"` to `"teacher"` (as `"admin"`, she sees all 74 kids and has full Admin rights).
2. **`Nguyễn Hoàng Gia Hoàng (Bi)`** (new child, doc `wBuYHP4prFinmw8EMrRt`): Word doc had a birthday typo `"22/20/2019"` (month 20). Needs correction via `[Sửa]` or Firestore update.
3. **`Phan Lê Minh Quân` (`25/02/2021`, doc `OnIHAko42Byk29DWgCka`) vs `Minh Quân` (`27/09/2023`, doc `PwNpwtHsGDysl1SyTNJ1`)**: Both assigned to teacher `Bùi Thị Hồng Thương`, 2.5 years apart in birth date → kept both separate pending user confirmation.
4. **`Hoàng Bảo Nam` (`20/05/2023`, doc `95Ru0jopfTmSKxWEXA14`)**: Not in new Word list → kept intact as `status: "paused"`.
5. **Parent accounts**: `RegisterPage` hides the "tài khoản phụ huynh" checkbox (`checkParent = false`) because there is no parent role in rules/RBAC. Ask the user before building a parent portal.
6. ~~Bulk re-import of targets~~ → done as **Target bank v2** (§5): the center sent `DANH SÁCH MỤC TIÊU (14-12).xlsx`; imported with `firebase/scripts/import_target_bank_v2.js` (see 06 §7).
7. ~~Per-child progress report~~ → done 2026-12-14 as the "Tiến bộ" tab (§5b). Possible follow-ups: PDF/image for parents, center-wide overview (children per bucket >75 / 50–75 / 25–50 / <25 %), result level in the BC Word export.
8. **Public homepage + blog (CMS)** — requested 2026-12-14, queued after the target bank; needs its own design round (Gemini image cost, editor library e.g. TipTap, meaning of "tag sale", reference sites only as inspiration).

---

## 4. Changelog — 2026-12-04 Performance & Bug-fix Pass (Claude Code)

Branch `claude/perf-bugfix` (worktree `..\HVEDU_claude_wt`), **not committed yet** — see 06 §0.

**Deploy needed after merge**
- `git push` (Vercel: frontend + `/api/fn`).
- `firestore:rules` (added `updateById` to `users` allowed fields; without it, admin edits of a staff profile that send `updateById` are rejected).

**Performance**
- Live Meta cache (`metaCache.ts` + `useMetaQuery.ts`): one `onSnapshot` on `Meta`, memory + IndexedDB, de-duplicated fetches, instant cached render, live refresh across users. Before: one `getDoc(Meta/x)` on every hook mount and no cross-user refresh.
- Dashboard: admins/managers query by `childId` instead of reading whole collections; teachers list comes from the cached `users`; planTasks/reportTasks cached per child.
- Plan/Report detail: one planTasks query by `planId` (before: one `getDoc` per task on every keystroke).
- Lazy routes + lazy modals + dynamic `docx` import: main bundle 1.7 MB → 1.1 MB.
- `ChildrenCard` memoised; O(1) target/field lookup; avatars resized to 512px before upload; no `Math.random()` in render.

**Bugs fixed**
- Dashboard teacher list was always empty (`where("id","in")` on a field user docs don't have).
- AI summary button always failed in production (client checked `ok`, server didn't send it).
- Profile save overwrote the new avatar with the old one and could be rejected by rules.
- `createPlanFromCarts` / `updatePlanFromCarts` / `createReportFromPlan` / `saveReportSaveds` could delete carts/drafts of other children or accept rows from another plan/child; `updateReportTasks` could touch rows of other reports.
- `deletePlan` left orphan reports/reportTasks/reportSaveds/comments.
- Plan/Report modals: loading overlay could stick forever; status select showed a value that wasn't in state; form reset even on failure.
- AddChildModal: "add" mode could overwrite the previously edited child; avatar/teachers leaked between opens; child without teacher allowed.
- Cart "Lưu nháp" spread cached data (Timestamps) back into Firestore; deleting in edit-plan mode deleted real carts.
- Approve/comment updated the UI before the server confirmed; Word export was signed by the clicking user instead of the author.
- Logout hung offline (awaited RTDB writes); `createStaffAccount` left orphan Auth users on failure and accepted any role.
- Child pages briefly acted on the previously opened child; ForgotPassword validation used `||`.

## 5. Changelog — 2026-12-14 Target Bank v2 (Claude Code)

Same branch `claude/perf-bugfix` (worktree `..\HVEDU_claude_wt`), **not committed yet**. Spec: `docs/superpowers/specs/2026-12-14-target-bank-v2-design.md`; plan: `docs/superpowers/plans/2026-12-14-target-bank-v2.md`.

**What teachers see**
- Ngân hàng mục tiêu: 15 fields numbered as in the Excel (1. … 15.), with "x kỹ năng · y mục tiêu".
- Field → list of skills (numbered, count, "n đã chọn") → targets of the skill in Excel order, with Trước/Sau to the neighbouring skill and "Chỉ đã chọn". Search inside a field groups results by skill. Example: **4. Tiền học đường → Viết → 10 mục tiêu**.
- Admin + all teachers (`role` admin/teacher) can add/edit/move (Lên/Xuống)/hide skills and targets; "+ Kỹ năng", "+ Mục tiêu" (modal: Lĩnh vực → Kỹ năng or "+ Tạo kỹ năng mới" → Mục tiêu, Cách thực hiện, Vị trí). Only admins see "Hiện mục đã ẩn" and can restore. `role: manager` and manager-only staff can't edit the bank. "Chọn" (cart) still needs admin or the child's teacher.
- Cart, KH, BC, Word export: rows ordered field → skill → target; skill shown above the target; Word "Mục tiêu" cell = "Kỹ năng: …" + target. Cart tags targets no longer in the bank as "Mục tiêu cũ" (can't be sent in a new plan).
- Level filter and `level`/`title` inputs removed (the new Excel has no levels; order replaces them). No AI images for targets (user decision).

**Data (from the Excel, parser `firebase/scripts/build_target_bank_v2.py`)**
- 15 fields / 224 skills / 544 targets. Field ids reused; `6rcl…` renamed "Giác quan"; old "Thị giác" `1pTe…` and "Thính giác" `Il8L…` archived (merged into sheet 11).
- Fixes applied to the sheet: field 4 rows 20–31 split into 5 skills (Đọc từ, câu, đoạn văn ngắn / Chính tả / Luyện đọc hiểu / Nhận biết số, dấu / Lượng tương ứng với số từ 1-10); field 11 rows 3/4/9 → Xúc giác, 10–12 → Thính giác; field 12 rows 45–66 → "Bắt chước phát âm".
- Duplicates dropped: 10. Vận động thô rows 15, 17, 19, 21, 22, 24, 25 repeated rows 4–14 (row 19's different how-to was merged into row 8).
- `firebase/scripts/data/` (bank JSON, backups) is gitignored — center material, kept on the machine.

**Deploy needed after merge (order matters — 06 §7)**
1. `firestore:rules` (new `skills` collection, `isBankWrite`, snapshot fields on planTasks/reportTasks, `order`/`archived` on fields). **Must go before the web deploy**, or teachers' bank edits are rejected.
2. `git push` → Vercel (UI + `/api/fn` snapshot/hidden-target checks).
3. `node import_target_bank_v2.js` (dry run) → show the counts to the user → `--apply`. Between steps 2 and 3 the web shows fields with no skills — run 3 right after 2.
- No index changes (delta query is single-field `updateAt`).

## 5b. Changelog — 2026-12-14 Progress report "Tiến bộ" (Claude Code)

Same branch, **not committed yet**. User decisions: score = support level reached (4 levels → 25/50/75/100 %); shown as a tab in the child's page (teacher, manager, admin).

- BC rows get **"Kết quả đạt được"** (`resultLevel` 1..4) under "Tổng kết" — in Tạo báo cáo (required before "Gửi"; saved in drafts) and in the BC detail while pending.
- New menu **Tiến bộ** (`/home/:childId/progress`): month picker (months = BC titles), KPI row (overall %, targets scored, fields up/down vs previous month), **radar** of field % (this month green, previous month gray dashed), field list with bar + previous-month tick + change (click = each target with its level), overall trend across months.
- Field % = mean of scored rows in that field; overall = mean of field %. Pending BCs count (chip "Có báo cáo chờ duyệt"). Old BCs without scores are listed as "chưa chấm".
- Backend: `createReportFromPlan`, `saveReportSaveds`, `updateReportTasks` store `resultLevel` (fn.js + localStore). Rules: `resultLevel` int 1..4 allowed on `reportTasks` / `reportSaveds`.

**Deploy needed**: included in the same `firestore:rules` deploy + `git push` as §5 (no data migration, no index).

## 5c. Changelog — 2026-12-15 Public homepage + blog (Claude Code)

Same branch, **not committed yet**. Full description: 08.

- `/` = public homepage (hero with the teachers' photos, stats, about, programs, process, team with credentials, parent quotes/videos/contact when filled, latest posts); `/blog` + `/blog/:slug`. Staff app moved to `/app`.
- "Quản lý trang web" (`/app/noi-dung`) for admin + staff with the new **Biên tập nội dung** permission: TipTap post editor (tags, SEO, cover, YouTube, images auto-compressed to WebP), homepage editor, image library (Cloudinary), editors list.
- Backend: 6 new actions (fn.js + localStore), rules for `posts`/`postContents`/`site`/`media` + `users.contentEditor`, one new index, `api/share.js` (share previews for bots), `api/sitemap.js`.
- Also: `ChildrenPage` is now lazy-loaded (main bundle −9 KB gz); local-mode auth restore fixed under React StrictMode (`subscribeLocalAuth`).
- Verified: tsc 0, `node --check` on all `api/*.js`, production build OK; local-mode browser run (headless Edge): homepage/blog/post at desktop + mobile, publish a post → appears on `/blog`, edit contact → appears on homepage, upload 4.3 MB PNG → 183 KB WebP, plain teacher sees "no permission", injected `<script>`/`onerror` stripped. **Not** run against real Firebase/Cloudinary (rules/index not deployed yet; `api/share.js` untested on Vercel).

**Deploy needed**: rules **and indexes** (`--only firestore:rules,firestore:indexes`) before `git push` — see 06 §8. No new env vars.

## 5d. Changelog — 2026-12-21 Load-speed pass (Claude Code)

- `index.html`: removed the CDN Bootstrap 5.1.3 CSS (duplicate of the bundled 5.3.8) and the render-blocking Popper + Bootstrap JS (no code uses Bootstrap JS); added preconnects (Firestore, Google Fonts).
- Realtime Database SDK is loaded on first use (`firebase/database.ts` keeps the same API; `firebase.config.ts` no longer calls `getDatabase`, exports `firebaseApp`). Main bundle 318 → 284 KB gz; RTDB is a 42 KB gz chunk loaded only after sign-in (presence).
- `App.tsx`: the splash progress timer (16 ms `setState`) no longer runs on public pages — it re-rendered the whole homepage ~60×/s until auth resolved.
- Images: WebP copies of `public/images/*.png` and the 192/512 icons; `constants/info.ts` points to them (7.2 MB → 0.77 MB). PNGs kept for manifest, `og:image`, Word exports.
- `vercel.json`: `/site|images|icons/*` cached 1 day + stale-while-revalidate 7 days.
- Homepage: hero image `fetchPriority="high"`; `useSiteHome` skips the second render when Firestore returns the cached content.
- Fix: "Thêm lĩnh vực" (BankPage) and "Chỉnh sửa kế hoạch" (PlanPage) looked like plain grey buttons on a direct load: `.target-add` lives in `TargetPage.css` (lazy chunk); both pages now import it.
- Verified: lazy RTDB wrapper unit-tested (order, unsubscribe-before-load, presence pattern; temp test removed); local-mode headless Chromium over public pages, login, `/app`, all child tabs, `/app/noi-dung`, mobile home/login: no broken images, no 4xx/5xx, no console errors.
- Known leftover: `url("/public/images/login-bg.png")` in Login/Register/ForgotPassword CSS never resolves (wrong path, image never shown).

**Deploy needed**: `git push` only.

## 5e. Changelog — 2026-12-22 Parent portal "Cổng phụ huynh" (Claude Code)

One login per child for the family (Luca-style parent app). Decisions (user): all 4 features; parents see **approved** plans/reports only; admin creates the account (username suggested from the child's name); view on the web only (no Word download).

- **Login**: username + password. Username `abc` = Firebase Auth email `abc@phuhuynh.hvedu.local` (`parent/parentAccount.ts`: `loginIdToEmail`, `suggestParentUsername` "Cao Nguyễn Phúc Nguyên (Gold)" → `phucnguyen.cao`). The login form accepts email (staff) or username (parent). Custom claims `{parent: true, childId}`. Forgot-password tells parents to ask the center.
- **Data**: `parentAccounts/{uid}` (profile, no `users` doc → every staff rule denies parents), `parentMessages`, `homeworks`, `announcements` (server-only). See 02 §1 "Parent portal".
- **Parent screen** `/phu-huynh` (`parent/ParentPortalPage.tsx`, lazy, mobile-first): Tổng quan (tiles, center notices, teachers) · Báo cáo (approved, per field, level chips, "Góp ý") · Tiến bộ (radar + trend, same maths as the staff tab) · Kế hoạch (approved + teacher note) · Bài tập (YouTube inline, "Bé đã làm" + note) · Trao đổi (chat, can point at a plan/report). Change password, logout. Parents are routed only to `/phu-huynh`; no Meta sync, no RTDB presence.
- **Staff**: new child tab "Phụ huynh" `home/:childId/phu-huynh` (`screens/parenthub/`): account (admin creates / resets password / renames / deletes; credentials box with "Chép để gửi Zalo"), homework CRUD (teachers of the child + admin), chat (anyone who can open the child, managers included). Admin page `/app/thong-bao` (`screens/announcements/`, button "Thông báo PH" on the admin home): notices to all parents or chosen children, pinned first.
- **API** (`fn.js` + `localStore.ts`): staff `parentHubGet`, `parentAccountSave`, `parentAccountDelete`, `parentMessageSend`, `homeworkSave`, `homeworkDelete`, `announcementList`, `announcementSave`, `announcementDelete`; parent `parentPortal`, `parentSendMessage`, `parentHomeworkDone`. `deleteChildDeep` also deletes the child's parent login (Auth + profile), messages, homework and removes it from announcement audiences.
- **Rules**: `firestore.rules` adds `parentAccounts` (owner/admin read, no client write); `database.rules.json` denies parents (`auth.token.parent`) on presence.
- Verified: `node --check`, `tsc`, production build; fn.js scenario test against an in-memory Firestore/Auth fake (permissions, approved-only, no leaks of `teacherIds`/`managerIds`/pending rows, isolation from other children, cascade delete); local-mode headless Chromium end-to-end (admin creates account → homework → chat → notices → parent login, every tab, guards on staff URLs, change password, mobile 390 px, staff sees the reply): 0 console errors.
- Not verified against real Firebase: creating Auth users with the `.local` domain + custom claims from Vercel (expected to work: Admin SDK does not check deliverability).
- Note: anyone who can self-register on Firebase Auth could take a username first (no data access, just blocks the name). Disable public email sign-up in Firebase Console if not already.

**Deploy needed**: `npx.cmd -y firebase-tools@latest deploy --only firestore:rules,database --project hvedu-hyvong`, then `git push`. No new indexes.

## 6. Workspace Files Outside Git Repo (`c:\Users\hien.do\Documents\Trung tam hy vong\`)

- `HVEDU_30_11_2026/` — Main Git repository
- `HVEDU_Danh_Sach_Muc_Tieu.xlsx` — Editable 18-tab Excel export of all 954 targets across 17 fields
- `CLAUDE_KNOWLEDGE_HVEDU/` — This Claude Knowledge Pack folder
