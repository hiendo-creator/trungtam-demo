# 04 — Codebase Map & Conventions

## 1. Repository Layout (`HVEDU_30_11_2026/`)

```text
HVEDU_30_11_2026/
├── CLAUDE.md                        # Auto-loaded by Claude Code
├── .gitignore                       # Blocks all secrets, local seeds, backups
├── .github/workflows/               # Optional Firebase deploy workflow
├── firebase/
│   ├── firebase.json                # Firestore + RTDB config
│   ├── firestore.rules              # Production Firestore security rules
│   ├── firestore.indexes.json       # Composite indexes
│   ├── database.rules.json          # RTDB presence rules
│   └── scripts/                     # Node admin scripts (serviceAccountKey.json is gitignored)
└── client/
    ├── vercel.json                  # SPA fallback rewrites + /api/fn function config
    ├── package.json                 # React 19, TS 4.9, Firebase 12, Zustand 5, PizZip, docx, file-saver
    ├── api/
    │   └── fn.js                    # ALL 14 backend endpoints on Vercel Serverless
    ├── public/
    │   └── images/                  # Field illustrations incl. suydoantamtri.png (17th field)
    └── src/
        ├── firebase.config.ts       # Firebase Web SDK init (hvedu-hyvong)
        ├── firebase/                # Wrappers switching between real Firebase & localStore.ts
        ├── models/                  # TypeScript interfaces (ChildrenModel, UserModel, PlanModel, ...)
        ├── zustand/                 # Global state stores (user, children, child, teachers, targets, skills, fields, plans, reports, carts, comments)
        ├── constants/
        │   ├── info.ts              # 17-field order, UI colors/icons, date helpers, stableIndex/pickStable, getRandomAvatar(seed), getToneTheme(seed)
        │   ├── metaCache.ts         # Live Meta sync (one onSnapshot), memory+IndexedDB cache, in-flight de-dup, subscribeMeta/notifyMetaChanged
        │   ├── useMetaQuery.ts      # Core cached query hook (stale-while-revalidate, live refresh)
        │   ├── useFirestoreWithMeta.ts / useFirestoreWithMetaCondition.ts   # thin wrappers over useMetaQuery (same signatures)
        │   ├── firebase/            # addDocData, updateDocData, setDocData, deleteDocData, touchMeta (all touch Meta)
        │   ├── logout.ts            # performLogout(childId?) — presence cleanup (1.5s cap) + signOut + clear caches
        │   ├── uploadAvatar.ts      # resize to 512px JPEG client-side, then /api/fn upload
        │   ├── convertTargetAndField.ts  # id→item lookup (WeakMap-indexed, O(1))
        │   ├── exportExcel.ts       # Styled OOXML .xlsx generator (PizZip + file-saver) for Children & Teachers
        │   ├── exportPlanDocx.ts    # Word export for Plans (load with dynamic import!)
        │   ├── exportReportDocx.ts  # Word export for Reports (load with dynamic import!)
        │   └── searchHelper.ts      # Vietnamese diacritic-insensitive search & name sort
        ├── hooks/                   # usePresence (RTDB /status), useViewingChild (RTDB viewingChildren)
        └── screens/
            ├── login/               # LoginPage
            ├── children/            # ChildrenPage (Home), ChildrenCard, CenterOverviewReport
            ├── dashboard/           # Dashboard shell (sidebar, mobile topbar, back nav, cart pill, bottom bar)
            ├── general/             # GeneralPage (child overview + [Sửa] button + 5 stat cards)
            ├── bank/                # BankPage + BankCard (17 fields grid with selected counts)
            ├── target/              # TargetPage: bank v2 step 2 (skills of a field) + step 3 (targets of a skill), edit/move/hide
            ├── cartDemo/            # CartDemoPage (target cart -> create/edit plan)
            ├── plan/ & plandetail/  # PlanPage, PlanDetailPage
            ├── report/, reportdetail/, addreport/
            ├── pending/             # PendingPage (pending plans + reports)
            └── modal/
                ├── manageChildren/  # ManageChildrenModal (Admin child list, status toggle, Excel export)
                ├── addChild/        # AddChildModal (Admin add/edit child & assign teachers/managers)
                ├── addTeacher/      # AddTeacherModal (Admin edit/delete teacher + Excel export)
                ├── editChildInfo/   # EditChildInfoModal (Teacher/Admin quick profile + avatar edit)
                ├── addTarget/, addField/, addPlan/, addReport/, comment/, logoutconfirm/
```

---

## 2. All 14 Backend Operations (`client/api/fn.js` & `localStore.ts`)

> Website actions added 2026-12-15 (`saveSitePost`, `deleteSitePost`, `saveSiteHome`, `uploadSiteImage`, `deleteSiteImage`, `setContentEditor`) are documented in 08 §3.

Every action returns `success: true` on success; errors are thrown as `{ code, message }` (`permission-denied`, `invalid-argument`, `not-found`, `failed-precondition`). Response shapes are identical in `fn.js` and `localStore.ts`.

| # | Action | Who | What it does | Returns |
|---|---|---|---|---|
| 1 | `createStaffAccount` | Admin | Auth user + `users/{uid}`; role must be `admin`/`teacher`, password ≥ 6; rolls back the Auth user if the Firestore write fails | `uid` |
| 2 | `createPlanFromCarts` | Admin / assigned teacher | `plans` (`pending`) + `planTasks`; deletes **only this child's** carts | `planId` |
| 3 | `updatePlanFromCarts` | Admin / assigned teacher | Replaces `planTasks` of a `pending` plan; requires `plan.childId === childId`; deletes only the sent cart ids of this child | `planId` |
| 4 | `deletePlan` | Admin / assigned teacher / author | Deletes `pending` plan + planTasks + comments, **cascades** to its reports, reportTasks, reportSaveds and the reports' comments | `deleted{planTasks, reports, reportTasks, reportSaveds, comments}` |
| 5 | `generateGoalSummaryAI` | Staff | Gemini 2.5 Flash summary; any Gemini error/empty answer → template fallback | `ok, summary, fallback?` |
| 6 | `createReportFromPlan` | Admin / assigned teacher | `reports` (`pending`) + `reportTasks` from an `approved` plan of this child; keeps only rows whose `planTaskId` belongs to the plan (`targetId` taken from the planTask); deletes this child+plan's drafts | `reportId, created{reports, reportTasks}, deleted{reportSaveds}` |
| 7 | `saveReportSaveds` | Admin / assigned teacher | Replaces this child's drafts (plan must exist and belong to the child) | `saved{reportSaveds}, deleted{reportSaveds}, items` |
| 8 | `updateReportTasks` | Admin / assigned teacher | Updates rows **of this report only** (accepts `tasks` or `reportTasks`) | `updatedCount` |
| 9 | `deleteReport` | Admin / assigned teacher / author | `pending` report + reportTasks + comments | `deletedCount, deleted{reports, reportTasks, comments}` |
| 10 | `updateChild` | Admin (all, incl. `teacherIds`/`managerIds`/`status`, cascades to 7 sub-collections) / assigned teacher (profile only) | `status` must be `studying`/`paused` | `childId, teacherChanged, updatedCount` |
| 11 | `deleteChildDeep` | Admin | Child + 7 related collections | `deleted{...counts}` |
| 12 | `deleteTeacherDeep` | Admin | Auth user + `users/{uid}` + strips uid from `teacherIds`/`managerIds` everywhere | `updatedCount` |
| 13 | `uploadTeacherAvatar` | Admin / self | Cloudinary `HVEdu/avatars/teacher/{uid}` | `avatar` |
| 14 | `uploadChildAvatar` | Admin / assigned teacher | Cloudinary `HVEdu/avatars/children/{childId}` | `avatar` |

Parent portal actions (2026-12-22): staff `parentHubGet`, `parentAccountSave`, `parentAccountDelete`, `parentMessageSend`, `homeworkSave`, `homeworkDelete`, `announcementList`/`Save`/`Delete` (admin); parent-only (no `users` doc → `handleParentFunction`) `parentPortal`, `parentSendMessage`, `parentHomeworkDone`. Client wrappers + types: `client/src/parent/parentApi.ts`; UI in `client/src/parent/` (portal, `MessageThread`, `HomeworkCard`, `ParentProgress`, `parent.css`), `screens/parenthub/`, `screens/announcements/`. Details: 05 §5e.

Helpers inside `fn.js`: `getAllDocs(db, col, ids)` (batched `getAll`), `commitOperations(db, ops)` (chunks of 400), `touchMeta(db, names)`, `CHILD_STATUSES`, `fallbackGoalSummary`.

---

## 3. Notable UI / UX & Utility Conventions

- **17th Field (`Suy đoán tâm trí`)**: ID `suyDoanTamTriField01`, illustration `/images/suydoantamtri.png`, purple circle `.illus-purple`, configured in `client/src/constants/info.ts`.
- **Excel Exports (`client/src/constants/exportExcel.ts`)**:
  - Uses already-installed `pizzip` + `file-saver` to generate styled `.xlsx` (navy bold header, freeze pane row 1, auto-filter, zebra rows, borders, tuned column widths) with **zero extra npm dependencies**.
  - Export-only buttons (`Xuất Excel`) live in `ManageChildrenModal` (exports currently filtered/displayed children) and `AddTeacherModal` (exports all teachers + teaching/managing child counts).
- **Data hooks**: `useFirestoreWithMeta` / `useFirestoreWithMetaCondition` never hang (`loading` is only true when nothing is cached; on error the cached data is kept). `useFirestoreWithMetaCondition` is disabled while `id` is falsy. See 02 §1.1.
- **ChildrenCard / ManageChildrenModal Teacher Display**: Filter teacher pills with `(t.role !== "admin" || t.position !== "Giám đốc")` so teaching staff who happen to have `admin` role still display, while the Director isn't cluttering legacy records.

---

## 4. Routing & Bundle (performance)

- **Public routes** (`/`, `/blog`, `/blog/:slug`) render before the splash/auth gate (`isPublicPath` in `App.tsx`); the staff home is **`/app`**, the content admin `/app/noi-dung` (08).
- `App.tsx`: every screen except `LoginPage`, `SplashPage` is `React.lazy` (`ChildrenPage` too since 2026-12-15); routes sit inside `<Suspense fallback={<SpinnerComponent/>}>`. `Dashboard` wraps its `<Outlet/>` in its own `<Suspense>`.
- `ChildrenPage` mounts `AddChildModal`, `AddTeacherModal`, `ManageChildrenModal` lazily and only while open.
- Word export (`docx`, ~350 KB) is a separate chunk loaded on click. Main bundle ≈ 1.1 MB (was 1.7 MB).
- `firebase.config.ts` no longer loads `firebase/functions` (all calls go to `/api/fn`).
- Target bank routes (v2): `/home/:childId/bank` (BankPage, fields) → `bank/:bankId` (TargetPage, skills) → `bank/:bankId/:skillId` (TargetPage, targets). Dashboard back button: targets → skills → fields.

### Progress report (Tiến bộ) files
| File | Role |
|---|---|
| `constants/progress.ts` | `buildProgress(reports, reportTasks, planTasks, bankIndex)` → months → fields (mean of `resultLevel × 25`), `parseMonth` (report title "MM/YYYY") |
| `screens/progress/ProgressPage.tsx` (+ `.css`) | route `/home/:childId/progress`, menu "Tiến bộ": month picker, KPI row, radar, field meter list (expand = targets), overall trend |
| `screens/progress/ProgressCharts.tsx` | hand-made SVG `RadarChart` (current = green fill, previous = gray dashed) and `TrendLine`; no chart library (bundle) |
| `screens/progress/ResultLevelSelect.tsx` | "Kết quả đạt được" picker used in AddReportRow, MobileReportCard, ReportTaskRow |

Data comes from the Dashboard stores already loaded for the child (`useReportStore`, `useTotalReportTaskStore`, `useTotalPlanTaskStore`) — no extra Firestore reads.

### Target bank v2 files
| File | Role |
|---|---|
| `constants/bankOrder.ts` | `ORDER_STEP`, `useBankIndex`, `visibleFields`, `skillsOfField`, `targetsOfSkill`, `isTargetActive`, `describeRow`, `sortRowsByBank`, `nextOrder`, `reorderChanges` |
| `constants/bankWrites.ts` | `createSkill`, `createTarget`, `updateBankDocs` (stamps + one `touchMeta`) |
| `constants/useFirestoreDelta.ts` | incremental `targets`/`skills` loader used by Dashboard |
| `screens/modal/addTarget/AddTargetModal.tsx` | add/edit target (field → skill or new skill → name, how-to, position) |
| `screens/modal/skill/SkillModal.tsx` | add / rename skill |
| `firebase/scripts/build_target_bank_v2.py` | Excel → `data/target_bank_v2.json` (merged cells, fixes, dedupe) |
| `firebase/scripts/import_target_bank_v2.js` | dry-run / apply / local-seed / self-test import (06 §7) |
| `api/fn.js` `buildTargetSnapshots`, `pickSnapshot` (+ mirrors in `localStore.ts`) | snapshot on plan/report rows, refuse hidden targets in new rows |

## 5. Screen Data Flow (who loads what)

- **ChildrenPage** (home): children (own + managed), plans/reports for badges, users. Cards are `React.memo` (`ChildrenCard`) and use zustand selectors.
- **Dashboard** (`/home/:childId/*` shell): loads the child with `getDoc` (reloaded on `Meta/children` change), fields, targets, interventions, plans, carts, reportSaveds, reports, comments, users (teachers = `child.teacherIds ∪ managerIds` filtered from cached users), planTasks/reportTasks of the child. Admin/manager (`hasFullChildAccess`) query by `childId ==`; teachers by `teacherIds array-contains uid`.
- **PlanDetailPage / ReportDetailPage**: plan/report taken from the store (fallback `location.state`); planTasks in ONE query by `planId`; rows grouped by field order (`useMemo`); approve updates the store only after the server write.
- **AddReportPage**: AI summary via `generateGoalSummaryAI` (checks `summary`, not `ok`); stale planTasks responses are ignored with a token ref.
- **CartDemoPage**: "Lưu nháp" updates only `{intervention, content, updateAt}` per cart, then one `touchMeta("carts")`; in edit-plan mode (`cartEdit`) deletes stay local until the plan is saved.

## 6. Removed Dead Code (2026-12-04)

Deleted unused files: `screens/target/target1/`, `target/TargetCard.jsx`, `target/targetData.js`, `dropdown/notification/`, `children/childrenData.js`, `general/generalData.js`, `bank/bankData.js`, `bank/BankPage1.css`, `userdetail/userDetailData (1).js`, `userdetail/UserStatCard.jsx`, `plandetail/MobileTaskCard.jsx`, `reportdetail/MobileTaskCard.tsx`, `modal/delete/`, `modal/comment/ExampleUsage.jsx`, `modal/comment/commentData.js`, `logoutconfirm/LogoutDemo.*`, `pending/pendingData.js`. Don't re-create them; grep before assuming a file is used.
