# 07 — Feature Playbook (how to ask for, and build, a feature)

This file is the "recipe book" for adding features to HVEDU without breaking caching, permissions or the 0đ stack. Read it together with 02 (data), 03 (roles) and 04 (code map).

---

## 1. How to give Claude a feature request (template for the user)

Write the request in Vietnamese or English, using this shape. Anything left out, Claude picks the convention used in this repo and says so.

```text
Tính năng: <tên ngắn>
Ai dùng: Admin / Giáo viên phụ trách / Quản lý (manager-only) / tất cả
Màn hình: <màn hình nào, ví dụ /home/:childId/plan hoặc modal Quản lý trẻ>
Hành vi: <bấm gì → thấy gì → lưu gì>
Dữ liệu: <collection/field mới nếu có, ví dụ plans.month>
Quyền: <ai được xem / sửa / duyệt>
Xuất file: <Word / Excel nếu có>
Không được thay đổi: <những gì phải giữ nguyên>
```

Examples that work well:
- "Thêm cột `Ghi chú phụ huynh` vào báo cáo, giáo viên phụ trách nhập, quản lý chỉ xem, xuất ra Word ở cuối bảng."
- "Admin xem thống kê số KH/BC theo tháng cho từng giáo viên trên trang tổng quan."

---

## 2. Decision table: where does the code go?

| The feature… | Do it in | Why |
|---|---|---|
| Reads data the user is already allowed to read | Client: `useFirestoreWithMeta` / `useFirestoreWithMetaCondition` | Cached + live-invalidated, 0 extra reads on re-visit |
| Writes ONE doc the user may write per `firestore.rules` | Client: `addDocData` / `updateDocData` / `deleteDocData` (they call `touchMeta`) | Simple, rules enforce it |
| Writes MANY docs, cascades, needs atomicity, or must be permission-checked against another doc (child, plan) | Server: new action in `client/api/fn.js` **and** `client/src/firebase/localStore.ts` | Admin SDK + batch; never trust the client |
| Uses a secret (Cloudinary, Gemini, Telegram…) | Server: `client/api/fn.js` only | Secrets live in Vercel env vars |
| Changes who can read/write | `firebase/firestore.rules` + UI flags + `fn.js` (all 3 layers) | See 03 §3 |

---

## 3. Recipe A — New backend action (`/api/fn`)

1. **`client/api/fn.js`** → add `case "myAction": { ... }` inside `handleFunction`:
   - Validate payload (`createApiError("invalid-argument", ...)`).
   - Load the parent doc(s) (child / plan / report) and check permission with `isAdmin`, `teacherIds.includes(uid)`, etc. **Always check that ids in the payload belong together** (e.g. `plan.childId === childId`, rows belong to `reportId`). Use `getAllDocs(db, col, ids)` to read many docs in one round trip.
   - Build an `ops` array and call `commitOperations(db, ops)` (auto-chunks by 400).
   - Call `touchMeta(db, ["<every collection you wrote>"])`.
   - Return a plain object; include `success: true` and every counter the UI shows (`deleted: {...}`, `updatedCount`…).
2. **`client/src/firebase/localStore.ts`** → add the same `case` in `invokeLocalFunction`, same checks, same response shape (wrapped as `{ data: {...} }`), call `touchMeta("<col>")`.
3. **Client call**:
   ```ts
   const res: any = await httpsCallable(functions, "myAction")({ ... });
   ```
   Wrap in `try { ... } catch (err) { handleToastError(...) } finally { setLoadingOverLay(false) }` and disable the button while running.
4. Verify: `node --check client/api/fn.js` and the TypeScript check.

---

## 4. Recipe B — Read data on a screen

```ts
const { data, loading } = useFirestoreWithMetaCondition<PlanModel>({
  key: `plansCache_${scope}_${childId}`,   // MUST uniquely identify the query
  metaDoc: "plans",                         // Meta doc that is touched when this data changes
  id: user?.id,                             // falsy => hook disabled
  nameCollect: "plans",
  condition: [where("childId", "==", childId)],
});
```

Rules:
- **Key = identity of the query.** Two hooks with the same key share one cache entry and one fetch, so the same key must always mean the same query (include role scope, user id, child id). Reuse existing keys when the query is the same (see 02 §1 "Cache keys").
- `metaDoc` for `planTasks` is `"plans"`, for `reportTasks` it is `"reports"` (they have no Meta doc of their own).
- Data is returned instantly from memory/IndexedDB with `loading=false`, then refreshed; it also refreshes **live** when another user changes that collection. Do not copy it into local state and edit it in place.
- A query on `teacherIds array-contains` + another `==` filter is allowed by the rules; a query that the rules cannot prove (e.g. no filter for a teacher) fails with `permission-denied`.

---

## 5. Recipe C — Write data from the client

```ts
await updateDocData({ nameCollect: "plans", id, valueUpdate: { comment }, metaDoc: "plans" });
```
- Only write the fields you change (never spread a whole cached object back: cached `Timestamp`s are plain maps and rules reject them).
- For new docs whose id you need up front: `const ref = doc(collection(db, "comments"))` then `addDocData({ ..., customId: ref.id })`.
- Update zustand stores **after** the write succeeds (no optimistic "approved" that silently fails).
- If you write with raw `setDoc/updateDoc/deleteDoc`, call `touchMeta("<col>")` once at the end.

---

## 6. Recipe D — New Firestore collection or field

1. Add the TypeScript model in `client/src/models/` (+ export in `models/index.ts`).
2. Add validation + read/write rules in `firebase/firestore.rules` (`hasOnlyAllowedFields([...])` must list the new field!). Remember the static query rule: no `is list` on `resource.data` in `allow read`.
3. New collection → create `Meta/<collection>` (admin script or first `touchMeta`) and decide its cache key.
4. If the collection belongs to a child, add it to the cascade lists in `fn.js` (`updateChild`, `deleteChildDeep`, `deleteTeacherDeep`) and in `localStore.ts`.
5. Composite index needed? Add it to `firebase/firestore.indexes.json`.
6. Tell Antigravity to deploy rules/indexes (see 06 §4).

---

## 7. Recipe E — New screen / route

1. Create `client/src/screens/<name>/<Name>Page.tsx` + `.css`.
2. Register it in `App.tsx` with `lazy(() => import(...))` (child pages go inside the `home/:childId` route; Dashboard's `<Outlet>` already has a `<Suspense>`).
3. Add the menu entry in `screens/dashboard/dashboardData.js` if it belongs to the sidebar.
4. Get the current child via `useParams().childId` and **guard** `const child = storeChild?.id === childId ? storeChild : null` — never act on the previously opened child.
5. Compute permissions with the standard flags (03 §3) and hide actions the role cannot do.

---

## 8. Recipe F — Export (Word / Excel)

- Word: follow `constants/exportPlanDocx.ts` / `exportReportDocx.ts`; Excel: `constants/exportExcel.ts` (PizZip, no extra deps).
- **Import exporters lazily** inside the click handler:
  ```ts
  const { exportPlanDocx } = await import("../../constants/exportPlanDocx");
  ```
  (keeps `docx` ~350 KB out of the main bundle).
- Sign documents with the author (`teacherMap[plan.authorId]?.fullName`), not the user who clicks export.

---

## 9. UI conventions (performance + consistency)

- Zustand: prefer selectors (`useXStore((s) => s.value)`) in components rendered many times (cards, rows).
- Lists of 50+ items: `React.memo` the card and pass stable callbacks (`useCallback`).
- Lookups by id: build a `Map`/object once with `useMemo` (or use `convertTargetField`, which is indexed).
- Never call `Math.random()` during render. For placeholder colours/avatars use `pickStable(array, id)` / `getRandomAvatar(id)` / `getRandomItem(id)` from `constants/info.ts`.
- Async handlers: `try/catch/finally` and always turn `setLoadingOverLay(false)` off in `finally`.
- Avatars: use `uploadTeacherAvatar` / `uploadChildAvatar` (they resize to 512px JPEG client-side).
- Logout: `performLogout(childId)` from `constants/logout.ts`.

---

## 10. Definition of done (run before handing back)

```powershell
node --check client/api/fn.js
npx.cmd --prefix client tsc -p client/tsconfig.json --noEmit
# optional, same as Vercel:
$env:CI="false"; $env:GENERATE_SOURCEMAP="false"; npm.cmd --prefix client run build
```
Then update `05_CURRENT_STATE_AND_DATA_NOTES.md` (changelog + anything Antigravity must deploy).
