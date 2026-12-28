# Kế hoạch thực hiện — Ngân hàng mục tiêu v2

Thiết kế đã duyệt: `docs/superpowers/specs/2026-12-14-target-bank-v2-design.md` (2026-12-14).
Làm trong worktree `HVEDU_claude_wt`, nhánh `claude/perf-bugfix`. Không commit (Antigravity commit).

Mỗi bước kết thúc bằng kiểm tra: `npx.cmd tsc --noEmit` (client) và/hoặc `node --check`.

| # | Việc | File chính | Kiểm tra |
|---|---|---|---|
| 1 | Parser Excel + sửa 3 chỗ lệch nhóm → `firebase/scripts/data/target_bank_v2.json`; `.gitignore` thư mục `data/` | `firebase/scripts/build_target_bank_v2.py` | 15 lĩnh vực / 552 mục tiêu; số mục tiêu từng kỹ năng ở §6.2 khớp |
| 2 | Models: `SkillModel`; thêm trường vào `TargetModel`, `FieldModel`, `PlanTaskModel`, `ReportTaskModel` | `client/src/models/*` | tsc |
| 3 | Rules: `skills`; `targets` cho giáo viên + validate; `fields.order/archived`; allow-list snapshot cho `planTasks`/`reportTasks` | `firebase/firestore.rules`, `firestore.indexes.json` | đọc lại các hàm validate |
| 4 | Đồng bộ tăng dần (`delta`) + `resetAt` trong `metaCache`/`useMetaQuery` | `constants/metaCache.ts`, `useMetaQuery.ts`, `useFirestoreWithMeta.ts` | tsc |
| 5 | Store + nạp dữ liệu: `useSkillStore`; Dashboard nạp skills/targets bằng delta | `zustand/*`, `screens/dashboard/Dashboard.tsx` | tsc |
| 6 | Tiện ích thứ tự + UI lĩnh vực theo id | `constants/bankOrder.ts`, `constants/info.ts` | tsc |
| 7 | Màn hình: Ngân hàng (thứ tự, đếm), Lĩnh vực → Kỹ năng, Kỹ năng → Mục tiêu; sửa/ẩn/lên/xuống; admin khôi phục | `screens/bank/*`, `screens/target/*`, `App.tsx` | tsc + build |
| 8 | Modal mục tiêu (lĩnh vực → kỹ năng → tên/cách làm/vị trí), modal kỹ năng | `screens/modal/addTarget/*`, `screens/modal/skill/*` | tsc |
| 9 | Backend: snapshot + chặn mục tiêu ẩn mới thêm, giữ dòng cũ (fn.js + localStore) | `client/api/fn.js`, `client/src/firebase/localStore.ts` | `node --check` + tsc |
| 10 | KH/BC/giỏ/Word: sắp theo lĩnh vực → kỹ năng → mục tiêu, nhãn kỹ năng, ưu tiên snapshot | `plandetail`, `reportdetail`, `addreport`, `cartDemo`, `constants/convertTargetAndField.ts` | tsc + build |
| 11 | Script nhập: `--dry-run` / `--apply` / backup / `resetAt` / `--local-seed` | `firebase/scripts/import_target_bank_v2.js` | `node --check`; chạy phần lập kế hoạch thuần trên JSON với dữ liệu giả |
| 12 | Tài liệu: CLAUDE.md, 02, 04, 05, 06 | `docs/claude-knowledge/*` | — |
| 13 | Kiểm tra cuối: tsc, `node --check`, `npm run build` | — | build xanh |
