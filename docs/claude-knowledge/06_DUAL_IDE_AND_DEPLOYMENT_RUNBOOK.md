# 06 — Dual-IDE Collaboration & Deployment Runbook (Antigravity + Claude Code)

This project is actively developed across **2 IDEs** (**Antigravity** and **Claude Code** installed locally on this Windows machine) pointing directly to the same folder:
`c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026`

> **Role Split (Important)**:
> - **Claude Code**: Focuses on feature improvements, UI/UX enhancements, refactors, and local verification (`tsc --noEmit`, `node --check`). **Do NOT run `git commit` or `git push` automatically** unless the user explicitly asks — leave clean working-tree edits for review.
> - **Antigravity**: Acts as the release/git owner — reviews diffs, verifies build/rules, runs `git commit` & `git push` (triggering Vercel deploy), and runs Firebase CLI deploys (`firestore:rules`, `indexes`, `database`) or live Firestore admin scripts.

Follow this runbook so both IDEs stay 100% aligned with zero conflicts or broken deployments.

---

## 0. Worktrees & Uncommitted Work (read first!)

Both IDEs edit the same files. On 2026-12-04 a `git reset --hard HEAD~1` in the main folder wiped Claude Code's uncommitted edits. Since then:

- **Long Claude Code jobs run in a git worktree** next to the repo, e.g. `..\HVEDU_claude_wt` on branch `claude/perf-bugfix` (`client/node_modules` there is a junction to the main tree's).
- **Before `git reset --hard`, `git checkout -- .`, `git clean` or `git stash` in the main folder**, run `git status -s` and `git worktree list`; if there are changes you did not make, ask the user first.
- **Merging Claude's worktree branch (Antigravity / user)**:
  ```powershell
  cd "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_claude_wt"
  git add -A
  git commit -m "perf+fix: ..."
  cd "..\HVEDU_30_11_2026"
  git merge claude/perf-bugfix
  # verify (section 3), then
  git push
  git worktree remove "..\HVEDU_claude_wt"   # after merge; remove the node_modules junction first if it complains
  ```
- Then deploy anything listed under "Deploy needed" in 05 §4 (e.g. `firestore:rules`).

---

## 1. Before Starting Any Session (Either IDE)

1. Check Git status and recent commits to see what the other IDE changed:
   ```powershell
   cd "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026"
   git status -s
   git log -n 8 --oneline
   ```
2. Read `CLAUDE.md` and relevant files in `docs/claude-knowledge/`.
3. Check whether `client/.env.local` has `REACT_APP_LOCAL_MODE=true` before running local dev (`npm.cmd --prefix client start` on port `3005`).
   - **NEVER** commit `client/.env.local` (already gitignored).
   - **NEVER** accidentally run tests against live Firestore when you meant to test in local mode.

---

## 2. Making Code Changes Safely

### Rule A — Frontend + Backend Parity
If you add or modify any `httpsCallable(functions, "<action>")`:
1. Update **`client/api/fn.js`** (live Vercel production API).
2. Update **`client/src/firebase/localStore.ts`** (local dev mock).
3. Verify payload field names AND response shape match what the calling React component destructures (e.g. `res.data.deleted`, `res.data.created`, `res.data.updatedCount`, `res.data.items`).

### Rule B — Permission Parity (Admin / Teacher / Manager)
Whenever adding a feature on child/plan/report/cart screens, enforce permissions in **ALL 3 layers**:
1. **UI** (`isAdmin`, `isAssignedTeacher`, `isChildManager`, `canTeachChild = isAdmin || isAssignedTeacher`).
2. **Serverless API + Local Store** (`client/api/fn.js` & `client/src/firebase/localStore.ts`).
3. **Firestore Security Rules** (`firebase/firestore.rules`) — remember NEVER to put `is list` on `resource.data` inside `allow read`!

### Rule C — Running Admin / Bulk Data Scripts Against Live Firestore
When writing a one-off Node script (e.g. bulk re-importing targets from `HVEDU_Danh_Sach_Muc_Tieu.xlsx`):
1. Load Firebase Admin from `firebase/scripts/node_modules/firebase-admin` and `firebase/scripts/serviceAccountKey.json`.
2. **Always dry-run first** (print counts & sample diffs before writing).
3. Batch writes in chunks of `<= 400` operations (`db.batch()` limit is 500).
4. **Always touch `Meta/{collectionName}`** with `{ lastUpdated: FieldValue.serverTimestamp() }` (`{ merge: true }`), otherwise clients will keep showing cached IndexedDB data!
5. Put temporary scripts outside the committed app code (or delete after use), and **never** commit credentials or private dumps.

---

## 3. Pre-Push Verification Checklist

Run these 3 checks before every `git commit` / `git push`:

```powershell
# 1. Serverless API syntax check
node --check "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026\client\api\fn.js"

# 2. TypeScript type-check (must exit 0)
npx.cmd --prefix "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026\client" tsc -p "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026\client\tsconfig.json" --noEmit

# 3. Verify no secret or backup files are staged
git -C "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026" status -s
```

Optional full production bundle check (same command Vercel runs):
```powershell
$env:CI="false"; $env:GENERATE_SOURCEMAP="false"; npm.cmd --prefix "c:\Users\hien.do\Documents\Trung tam hy vong\HVEDU_30_11_2026\client" run build
```

---

## 4. Deploy Checklist

| What Changed | How to Deploy |
|---|---|
| `client/src/**` or `client/public/**` | `git commit` + `git push` → Vercel auto-deploys frontend |
| `client/api/fn.js` or `client/vercel.json` | `git commit` + `git push` → Vercel auto-deploys `/api/fn` |
| `firebase/firestore.rules` | `npx.cmd -y firebase-tools@latest deploy --only firestore:rules --project hvedu-hyvong` (in `firebase/`) + `git push` |
| `firebase/firestore.indexes.json` | `npx.cmd -y firebase-tools@latest deploy --only firestore:indexes --project hvedu-hyvong` (in `firebase/`) + `git push` |
| `firebase/database.rules.json` | `npx.cmd -y firebase-tools@latest deploy --only database --project hvedu-hyvong` (in `firebase/`) + `git push` |
| Live Firestore data (via Node script) | Takes effect immediately after script finishes + touches `Meta/{col}` (no Vercel deploy needed) |

---

## 5. Common Production Troubleshooting

1. **Vercel build fails on `npm install`**: Check `client/vercel.json` still has `"installCommand": "npm install --legacy-peer-deps"` and Root Directory in Vercel settings is `client`.
2. **Vercel build fails on ESLint warning**: Ensure `client/vercel.json` has `"buildCommand": "CI=false GENERATE_SOURCEMAP=false npm run build"`.
3. **API `/api/fn` returns 500 `Chưa cấu hình FIREBASE_SERVICE_ACCOUNT_JSON`**: Verify `FIREBASE_SERVICE_ACCOUNT_JSON` is set in Vercel → Settings → Environment Variables for `Production` and trigger a Redeploy.
4. **Avatar upload fails with Cloudinary 403**: Check Cloudinary account email verification & API key/secret in Vercel Env Vars (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
5. **Teacher sees 0 children on live site**:
   - Check browser DevTools console for `Missing or insufficient permissions`.
   - Confirm `firebase/firestore.rules` was deployed and does NOT use `is list` on `resource.data` inside `allow read`.
   - Confirm `children/{id}.teacherIds` or `managerIds` contains the teacher's exact Firebase Auth UID (not email!).
6. **Users still see old data after a Firestore script**: You forgot to update `Meta/{collectionName}.lastUpdated` — touch it and reload the page!
7. **Vercel Hobby blocks deploy (`hien.do@DLAP-... is not a member of the team`)**: Vercel Hobby requires the Git commit author email to belong to the GitHub owner (`hiendo-creator`). Keep repo Git config set to:
   - `git config user.name "hiendo-creator"`
   - `git config user.email "326788426+hiendo-creator@users.noreply.github.com"`

---

## 6. Keeping Both IDEs In Sync

After finishing a major feature, schema change, or deployment change in **either** Antigravity or Claude Code:
- Update `docs/claude-knowledge/05_CURRENT_STATE_AND_DATA_NOTES.md` (and `CLAUDE.md` if architecture/rules changed).
- Commit the doc update along with your code so the next IDE session starts with 100% accurate context.

---

## 7. Target Bank v2 — Deploy & Import Runbook (2026-12-14)

What it is: 05 §5. Design: `docs/superpowers/specs/2026-12-14-target-bank-v2-design.md`.

**Order (do not swap 1 and 2):**
1. Merge `claude/perf-bugfix` (§0), run the checks in §3.
2. Deploy rules **first** (from `firebase/`):
   ```powershell
   npx.cmd -y firebase-tools@latest deploy --only firestore:rules --project hvedu-hyvong
   ```
3. `git push` → Vercel. No index deploy needed.
4. Import the bank (from `firebase/scripts`, `serviceAccountKey.json` present, `npm install` done):
   ```powershell
   # data/target_bank_v2.json must exist (it is gitignored). To rebuild it from the Excel:
   python -I build_target_bank_v2.py "C:\Users\hien.do\Downloads\DANH SÁCH MỤC TIÊU (14-12).xlsx" data/target_bank_v2.json
   npm.cmd run bank:test       # self-test of the planner, no Firestore access
   npm.cmd run bank:dry-run    # READ ONLY: prints what will change
   ```
   Show the dry-run report to the user. Expect 15 fields / 224 skills / 544 targets; old targets used by carts/plans/reports are **hidden**, unused ones **deleted**; it also lists carts holding old targets and pending plans with old targets (they stay valid; their old rows keep their names).
   ```powershell
   npm.cmd run bank:apply      # writes data/backup_<time>.json first, then imports
   ```
   - Re-running refuses (`importBatch` already present). `node import_target_bank_v2.js --apply --force` replaces an earlier import (old v2 skills/targets get hidden/deleted the same way).
   - It sets `Meta/{fields,skills,targets}` incl. `resetAt` → every client reloads the bank once.
5. Check on the web: 15 numbered fields; **4. Tiền học đường → Viết** shows 10 targets in Excel order; a teacher can add a target with "+ Mục tiêu"; a manager-only account sees no edit buttons.

**Restore**: the backup JSON holds the previous `fields`/`skills`/`targets` (timestamps as `{__type:"Timestamp",seconds,nanoseconds}`); write them back with a small admin script, then touch `Meta/*` with `resetAt`.

**Local mode** (`REACT_APP_LOCAL_MODE=true`): `node import_target_bank_v2.js --local-seed ..\..\client\public\local-seed.json --out <file>` writes a seed with the new bank; replace `client/public/local-seed.json` with it (gitignored) and clear local data (`resetLocalSeedData`).

**Writing to the bank from code**: use `client/src/constants/bankWrites.ts` (`createSkill`, `createTarget`, `updateBankDocs`) — it stamps `updateAt`/`updateById` (required by rules + incremental sync) and touches Meta. Never `deleteDoc` a target/skill from the app.

## 8. Public Website — Deploy Runbook (2026-12-15)

What it is: 08. Ships together with §7 (same branch).

1. Deploy rules **and the new index** first (from `firebase/`):
   ```powershell
   npx.cmd -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project hvedu-hyvong
   ```
   The `posts (status, publishedAt)` index takes a few minutes to build; until it is ready `/blog` shows "Chưa tải được bài viết" (only matters once a post is published).
2. `git push` → Vercel. No new env vars (`api/share.js`, `api/sitemap.js` reuse the Firebase admin vars; uploads reuse the Cloudinary vars).
3. Check: `/` loads without login; "Đăng nhập" → `/login` → after login lands on `/app`; old bookmarks to `/home/<childId>/...` still work.
4. As admin: user menu → "Quản lý trang web" → "Người biên tập" (grant), "Trang chủ → Liên hệ" (fill contact), write and publish a test post, open it signed out, share its link on Facebook/Zalo (preview should show title + cover).
5. If share previews do not show: open `https://<domain>/api/share?slug=<slug>` directly — it must return HTML with `og:title`. The bot rule lives in `client/vercel.json` → `rewrites[0].has`.

**Rollback**: revert the commit and redeploy. Leftover docs in `posts`/`site`/`media` are harmless; the extra rules only grant read access to published content.

