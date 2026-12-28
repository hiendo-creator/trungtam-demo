# 02 — Database Schema, Caching & Security Rules

## 1. Firestore Collections (`hvedu-hyvong`)

### `users/{uid}` (Doc ID = Firebase Auth UID)
| Field | Type | Notes |
|---|---|---|
| `fullName` | `string` | Full Vietnamese name |
| `shortName` | `string` | Short/display name |
| `email` | `string` | Login email |
| `phone` | `string` | Phone number (SĐT) |
| `avatar` | `string` | Cloudinary HTTPS URL |
| `birth` | `string` | `DD/MM/YYYY` |
| `gender` | `string` | `Nam` / `Nữ` |
| `position` | `string` | e.g., `Giám đốc`, `Giáo viên` |
| `role` | `string` | `admin` \| `teacher` \| `manager` |
| `telegramChatId` | `string` | Optional Telegram notification ID |
| `createAt`, `updateAt` | `Timestamp` | Server timestamps |

### `children/{childId}`
| Field | Type | Notes |
|---|---|---|
| `fullName` | `string` | Child's full name (often includes nickname in parentheses) |
| `shortName` | `string` | Nickname (tên gọi ở nhà) |
| `avatar` | `string` | Cloudinary HTTPS URL or `""` (empty for new kids until teacher uploads) |
| `birth` | `string` | `DD/MM/YYYY` |
| `gender` | `string` | `Nam` / `Nữ` / `""` |
| `status` | `string` | `"studying"` (Đang can thiệp) \| `"paused"` (Tạm dừng) |
| `teacherIds` | `string[]` | UIDs of assigned teaching teachers |
| `managerIds` | `string[]` | UIDs of assigned reviewing managers (duyệt KH/BC) |
| `parentIds` | `string[]` | Reserved array `[]` |
| `parentName`, `parentPhone`, `address`, `note` | `string` | Optional parent & profile notes (editable via `[Sửa]` on GeneralPage) |
| `updateById` | `string` | UID of last updater |
| `createAt`, `updateAt` | `Timestamp` | Server timestamps |

> **Target bank v2 (2026-12-14)**: the bank is 3 levels — **Lĩnh vực (`fields`) → Kỹ năng (`skills`) → Mục tiêu (`targets`)** — from the center's Excel "DANH SÁCH MỤC TIÊU (14-12)": 15 visible fields, 224 skills, 544 targets. Spec: `docs/superpowers/specs/2026-12-14-target-bank-v2-design.md`. Bank items are **never hard-deleted by the app**: hiding = `archived: true` (only admins can restore).

### `fields/{fieldId}` (Intervention Domains — 15 visible + 2 archived)
- `name`: Domain name (ids unchanged since v1; `6rcljcLc1hJnsPugnTJH` renamed to `Giác quan`)
- `desc`: Optional description
- `order` *(v2)*: 1..15 = number in the Excel sheet name ("4. Tiền học đường"); the UI shows `order. name`
- `archived` *(v2)*: `true` for the 2 old fields merged into Giác quan (`1pTeKHmQVYVZt2UjfCc3`, `Il8L9AKjZEI0v8ekQDhy`)
- Icon/colour per field: `FIELD_UI_BY_ID` in `client/src/constants/info.ts` (by id, not by name)

### `skills/{skillId}` *(new in v2)* — Kỹ năng (sub-group of a field)
- `fieldId`, `name`, `order` (spaced by 1000), `archived`
- `createdById`, `updateById`, `importBatch` (`"2026-12-14"` for imported rows), `createAt`, `updateAt`

### `targets/{targetId}` (Goal Bank)
- `fieldId`, `skillId` *(v2)*, `name` (goal statement), `content` (how-to / strategy)
- `order`: position **inside its skill**, spaced by 1000 (`ORDER_STEP`, insert = midpoint, renumber when no gap)
- `archived` *(v2)*, `createdById`, `updateById`, `importBatch`, `createAt`, `updateAt`
- Deprecated (v1 only, not written any more): `level`, `levelString`, `title`
- A target is **selectable** only if it is not archived, has a `skillId`, and its skill exists and is not archived (`isTargetActive` in `constants/bankOrder.ts`; same check on the server in `buildTargetSnapshots`).

### `interventions/{id}` (4 Support Levels)
- `name`, `level` (support prompt levels used in plans & reports)

### `carts/{cartId}` (Temporary Target Cart before creating Plan)
- `childId`, `fieldId`, `targetId`, `name`, `content`, `intervention` (`level` = deprecated v1 field)
- `teacherIds`, `managerIds`, `authorId`, `createAt`, `updateAt`

### `plans/{planId}` (Intervention Plans — `type: "KH"`)
- `type`: `"KH"`
- `title`: Month/period string (e.g. `"04/2026"`)
- `childId`, `teacherIds`, `managerIds`, `authorId`, `updateById`
- `status`: `"pending"` (Chờ duyệt) \| `"approved"` (Đã duyệt)
- `comment`: Latest manager feedback text
- `createAt`, `updateAt`

### `planTasks/{planTaskId}`
- `planId`, `childId`, `targetId`, `content`, `intervention`
- `teacherIds`, `managerIds`, `authorId`, `createAt`, `updateAt`
- **Snapshot (v2, written by `/api/fn`)**: `targetName`, `skillId`, `skillName`, `fieldId` — copied from the bank when the row is saved, so KH/BC/Word keep their text when the bank is edited or a target is hidden. Screens use `describeRow()` (snapshot first, bank fallback for older rows) and `sortRowsByBank()` (field → skill → target order).
- Server rule: a hidden/missing target can't be **added** to a plan (`failed-precondition`); rows already in the plan being edited are kept ("grandfathered").

### `reports/{reportId}` (Intervention Reports — `type: "BC"`)
- `type`: `"BC"`, `planId`, `title`, `childId`
- `teacherIds`, `managerIds`, `authorId`, `updateById`
- `status`: `"pending"` \| `"approved"`
- `comment`: Latest manager feedback text

### `reportTasks/{reportTaskId}` & `reportSaveds/{id}`
- `reportTasks`: `reportId`, `planId`, `planTaskId`, `targetId`, `childId`, `content`, `isEdit`, `teacherIds`, `managerIds`, `authorId` (+ v2 snapshot `targetName`, `skillId`, `skillName`, `fieldId` copied from the plan row by `createReportFromPlan`) and **`resultLevel`** (progress report, below)
- `reportSaveds`: Draft report items before final submission (`total`, `content`, `intervention`, `planId`, `planTaskId`, `targetId`, `childId`, `teacherIds`, `managerIds`, `authorId`, `resultLevel`)
- **`resultLevel`** *(2026-12-14, "Kết quả đạt được")*: int 1..4 = the support level the child **reached** for that target (= `interventions.level`: 1 Cô hỗ trợ thể chất, 2 cử chỉ kèm lời nói, 3 gợi nhắc bằng lời, 4 trẻ thực hiện độc lập). Score = level × 25 %. Required by the UI when sending a BC (not by the server, so older clients keep working); editable while the BC is pending. Older rows have none ("chưa chấm") and are left out of the progress %. Not to be confused with `intervention` (the support level **planned** in the KH).

### `comments/{commentId}`
- `_id`: Target `planId` or `reportId` (NOTE: field name is `_id`, NOT `idType`!)
- `type`: `"KH"` \| `"BC"`
- `childId`, `authorId`, `content`, `teacherIds`, `managerIds`, `createAt`, `updateAt`

### Website: `posts`, `postContents`, `site/home`, `media` *(new 2026-12-15)*
Public homepage + blog content. Published posts and `site/home` are readable **without sign-in**; `media` and drafts only by content editors (`isContentEditor()` = admin or `users.contentEditor == true`). Client writes are denied — every write goes through `/api/fn` (`saveSitePost`, `deleteSitePost`, `saveSiteHome`, `uploadSiteImage`, `deleteSiteImage`, `setContentEditor`). Index: `posts (status ASC, publishedAt DESC)`. `users.contentEditor` (bool) is in the admin allow-list of `isValidUserAdmin`. Full field list: 08 §2.

### Parent portal: `parentAccounts`, `parentMessages`, `homeworks`, `announcements` *(new 2026-12-22)*
- `parentAccounts/{uid}` (uid = parent's Firebase Auth uid): `childId, username, displayName, createAt, updateAt, createById, updateById, lastSeenAt`. Auth email = `<username>@phuhuynh.hvedu.local`, claims `{parent: true, childId}`. Rules: read by owner/admin, no client write. Local mode also stores `email`.
- `parentMessages/{id}`: `childId, text, fromParent, authorId, authorName, refType ('plan'|'report'|''), refId, refLabel, createAt`.
- `homeworks/{id}`: `childId, title, description, videoUrl, dueDate ('yyyy-mm-dd'), authorId, authorName, createAt, updateAt, doneAt, parentNote`.
- `announcements/{id}`: `title, body, audience ('all'|'children'), childIds[], pinned, authorId, authorName, createAt, updateAt`.
- All four are written and read **only through `/api/fn`** (default deny). Queries use only `where childId ==`, `audience ==`, `childIds array-contains` and sort in memory → no composite index. Not Meta-cached (fetched on open / tab focus).

### `Meta/{collectionName}` (CRITICAL CACHE CONTROL)
- Doc IDs: `users`, `children`, `fields`, `targets`, `skills` *(v2, created by the import script — teachers may only update `lastUpdated`, not create Meta docs)*, `interventions`, `plans`, `reports`, `carts`, `reportSaveds`, `comments`
- Field: `lastUpdated: Timestamp`
- `resetAt: Timestamp` *(v2, `targets` and `skills` only)*: set by bulk scripts that hard-delete; clients with an older incremental cache drop it and reload in full once.
- Client hooks compare `Meta/{name}.lastUpdated` against the cached version. **Always touch `Meta/{name}` on any write!**
- `planTasks` use `Meta/plans`, `reportTasks` use `Meta/reports` (there is no `Meta/planTasks` / `Meta/reportTasks`). Every server action that writes tasks also touches the parent's Meta doc.

### 1.1 Client cache architecture (since 2026-12-04)

```text
App.tsx (after login) ── startMetaSync() ── ONE onSnapshot(collection "Meta")
                                              │ version changed (not hasPendingWrites)
                                              ▼
constants/metaCache.ts   memory Map + IndexedDB (localforage) + in-flight de-dup
   ▲ revalidate(key, metaDoc, fetcher)        │ subscribeMeta(name, fn)
   │                                          ▼
constants/useMetaQuery.ts ── useFirestoreWithMeta / useFirestoreWithMetaCondition (same signatures as before)
```
- Cached data is returned immediately (`loading=false`); the hook refetches only if the Meta version differs, and refetches **live** when anyone writes (no page reload needed).
- Same `key` mounted twice ⇒ one fetch, shared result. If no live snapshot is available, `getMetaVersion` falls back to one `getDoc(Meta/x)` per 1.5 s.
- Writes from this browser call `touchMeta(name)` → `notifyMetaChanged(name)` so the UI refreshes without waiting for the snapshot. Local mode (`REACT_APP_LOCAL_MODE=true`) uses the same notify path.
- Logout (`constants/logout.ts → performLogout`) clears memory cache + IndexedDB.

**Cache keys in use (reuse them when your query is the same):**

| Key | Query | Where |
|---|---|---|
| `admin_childrenCache` / `${uid}_childrenCache` | all children / `teacherIds array-contains uid` | ChildrenPage, Dashboard, UserDetailPage |
| `${uid}_managedChildrenCache` | `managerIds array-contains uid` | ChildrenPage |
| `plansCache_admin` / `plansCache_${uid}` (+ `${uid}_managedPlansCache`) | plans for home badges | ChildrenPage |
| `reportsCache_admin` / `reportsCache_${uid}` (+ `${uid}_managedReportsCache`) | reports for home badges | ChildrenPage |
| `plansCache_full_${childId}` / `plansCache_${uid}` | plans of child (admin/manager: `childId ==`) | Dashboard |
| `reportsCache_full_${childId}` / `reportsCache_${uid}` | reports of child | Dashboard |
| `cartsCache_full_${childId}` / `cartsCache_${uid}` | carts | Dashboard |
| `reportSavedsCache_full_${childId}` / `reportSavedsCache_${uid}` | report drafts | Dashboard |
| `commentsCache_${full\|uid}_${childId}` | comments of child | Dashboard |
| `planTasksCache_${scope}_${childId}` / `reportTasksCache_${scope}_${childId}` | tasks of child (metaDoc plans / reports) | Dashboard |
| `users`, `fieldsCache`, `interventions` | whole collection | ChildrenPage / Dashboard |
| `targetsDeltaCache`, `skillsDeltaCache` | **incremental** (`useFirestoreDelta`): first read full, then only `where("updateAt", ">=", syncedAt)` merged by id | Dashboard → `useTargetStore` / `useSkillStore` |

**Incremental bank sync (v2)** — `constants/useFirestoreDelta.ts` + `revalidateDelta` in `metaCache.ts`. With ~1k targets, a full reload on every bank edit by every open client would eat the Spark quota (50k reads/day). Rules for anything that writes `targets`/`skills`:
1. Always stamp `updateAt: serverTimestamp()` (rules require `updateAt == request.time` and `updateById == auth.uid` via `isBankWrite()`).
2. Never hard-delete from the app: set `archived: true` (deletes are invisible to the delta query).
3. Touch `Meta/targets` / `Meta/skills` once per action (`constants/bankWrites.ts` does all three).
4. A bulk script that hard-deletes must set `Meta/{targets,skills}.resetAt`.

> ⚠️ `plansCache_${uid}` is used by both ChildrenPage and Dashboard (non-full scope) — they must stay the **same query** (`teacherIds array-contains uid`). If you change one, rename the key.

---

## 2. Realtime Database (`hvedu-hyvong-default-rtdb`)
- Used for teacher online/offline status (`/status/{uid}`) and live "currently viewing child" presence (`useViewingChild` hook).
- Rules in `firebase/database.rules.json` require authenticated users and deny parent accounts (`auth.token.parent != true`).

---

## 3. Firestore Security Rules (`firebase/firestore.rules`) — Critical Rules & Gotchas

1. **Static Query Analysis Rule (NEVER violate)**:
   - Firestore evaluates query permissions statically against `allow read` rules.
   - **DO NOT** write `resource.data.managerIds is list && request.auth.uid in resource.data.managerIds` inside `allow read`! That caused teachers to see 0 children when querying `where("managerIds", "array-contains", uid)`.
   - Instead write: `(isStaff() && request.auth.uid in resource.data.teacherIds) || (isStaff() && request.auth.uid in resource.data.managerIds)`.
   - `hasUidInList(docData, field)` with `is list` is ONLY safe on `get()` documents or inside write rules.
2. **Cascade Rule on Assignment Changes**:
   - Whenever `children/{childId}.teacherIds` or `managerIds` changes, update `teacherIds` and `managerIds` on all child sub-collections (`plans`, `planTasks`, `reports`, `reportTasks`, `carts`, `reportSaveds`, `comments`) so queries match immediately.
3. **Manager Write Boundary in Rules**:
   - On `plans` and `reports`: `isChildManagerForWrite(resource.data)` ONLY allows updating `['status', 'comment', 'updateById', 'updateAt']` and ONLY transitioning `pending -> approved` (or keeping status unchanged when commenting).
   - On `children`, `carts`, `planTasks`, `reportTasks`, `reportSaveds`: managers cannot write unless they are ALSO in `teacherIds` or `admin`.
4. **`users` self/admin updates** (`isValidUserAdmin`): allowed fields include `updateById` (added 2026-12-04 — needs `firestore:rules` deploy). A user editing their own profile writes only `{fullName, phone}` (+ server-side avatar via `/api/fn`).
5. **`hasOnlyAllowedFields([...])`**: when you add a new field to a collection, add it to the matching allow-list in the rules or every write containing it is rejected.
