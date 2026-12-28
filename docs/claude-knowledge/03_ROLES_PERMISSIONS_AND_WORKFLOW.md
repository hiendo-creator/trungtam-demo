# 03 — Roles, Permissions & Business Workflow

## 1. Permission Matrix (Per Child)

A staff member can simultaneously be a **Teacher** (`teacherIds`) for some children AND a **Manager** (`managerIds`) for other children (or even both on the same child).

| Capability | Admin (`role == "admin"`) | Assigned Teacher (`uid in child.teacherIds`) | Manager-Only (`uid in child.managerIds`, NOT in `teacherIds`) | Both Teacher + Manager (`uid in both`) |
|---|---|---|---|---|
| See all children / manage staff / add/delete children / change child status | ✅ | ❌ | ❌ | ❌ |
| Export Excel (Manage Children & Manage Teachers modals) | ✅ (Admin modals) | ❌ | ❌ | ❌ |
| See assigned children on Home (`ChildrenPage`) | ✅ All | ✅ Taught | ✅ Managed | ✅ Both |
| Edit child profile info (`[Sửa]`) & upload child avatar | ✅ | ✅ | ❌ | ✅ |
| Browse Target Bank (`Ngân hàng mục tiêu`) | ✅ (+ Add target) | ✅ (+ Pick into cart) | ✅ (View-only, cannot pick) | ✅ (+ Pick into cart) |
| Target Cart (`Giỏ mục tiêu`) & Create/Edit/Delete Pending Plan | ✅ | ✅ | ❌ (Hidden & API-blocked) | ✅ |
| Create / Save Draft / Edit / Delete Pending Report | ✅ | ✅ | ❌ (Hidden & API-blocked, read-only view) | ✅ |
| Comment / Feedback (`Góp ý`) on Plan or Report | ✅ | ✅ (if permitted) | ✅ | ✅ |
| Approve (`Duyệt`: `pending -> approved`) Plan or Report | ✅ | ❌ | ✅ | ✅ |
| Export Approved Plan / Report to Word (`.docx`) | ✅ | ✅ | ✅ | ✅ |
| Parent login of the child: create / reset password / rename / delete | ✅ | ❌ (sees username) | ❌ | ❌ |
| Homework for the family (`homeworks`) | ✅ | ✅ | ❌ (view) | ✅ |
| Chat with the family (`parentMessages`) | ✅ | ✅ | ✅ | ✅ |
| Center notices to parents (`/app/thong-bao`) | ✅ | ❌ | ❌ | ❌ |

**Parent account** (role `parent` in the client store, no `users` doc): sees only its own child at `/phu-huynh`: profile, teachers, **approved** plans/reports, progress, homework (can mark done + note), chat, notices. Everything goes through `/api/fn` `handleParentFunction`; Firestore rules deny it everything except its own `parentAccounts` doc.

---

## 2. Core Intervention Workflow

1. **Target Selection (`Ngân hàng mục tiêu` → `/home/:childId/bank` & `/bank/:bankId`)**:
   - Teacher browses 17 developmental fields, filters by Level (`1`–`5`) or keyword, clicks `Chọn` to add targets to `carts`.
   - Sticky bottom bar shows selected target count and button `Hoàn thành · Lưu & Tạo KH` → navigates to `/home/:childId/cart`.
2. **Create Plan (`Giỏ mục tiêu` → `/home/:childId/cart`)**:
   - Teacher picks month (`title`), intervention support level (`intervention`), edits teaching content (`content`), submits → calls `createPlanFromCarts`.
   - Creates `plans` (`status: "pending"`) + `planTasks` and clears `carts`.
3. **Review & Approval (`Chờ duyệt` → `/home/:childId/pending` → `/plan/:id`)**:
   - Assigned Manager (or Admin) opens pending plan, optionally clicks `Góp ý` (saves to `comments` + `plans.comment`) or clicks `Duyệt` (`status: "approved"`).
   - While `pending`, Assigned Teacher can still `Chỉnh sửa` (loads tasks back into cart via `cartEdit`) or `Xóa`.
4. **Create Monthly Report (`Báo cáo can thiệp` → `/home/:childId/addreport`)**:
   - Only available for `approved` plans.
   - Teacher fills progress summary (`total`) per target (optionally uses `generateGoalSummaryAI` for AI-assisted summary), can save draft (`saveReportSaveds`) or submit (`createReportFromPlan` → creates `reports` with `status: "pending"` + `reportTasks`).
5. **Approve & Export Word**:
   - Manager reviews pending report (`Góp ý` / `Duyệt`).
   - Once `approved`, staff can export formatted `.docx` via `exportPlanDocx.ts` / `exportReportDocx.ts`.

---

## 3. Enforcement Layers (All 3 Must Stay In Sync)

1. **Frontend UI**:
   - `GeneralPage.tsx`, `Dashboard.tsx`, `TargetPage.tsx`, `CartDemoPage.tsx`, `PlanPage.tsx`, `PlanDetailPage.tsx`, `ReportPage.tsx`, `ReportDetailPage.tsx`, `AddReportPage.tsx`
2. **Backend Serverless API + Local Mock**:
   - `client/api/fn.js` (production Vercel)
   - `client/src/firebase/localStore.ts` (local dev)
3. **Database Security Rules**:
   - `firebase/firestore.rules`
