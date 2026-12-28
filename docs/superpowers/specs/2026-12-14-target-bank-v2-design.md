# Thiết kế — Ngân hàng mục tiêu v2 (Lĩnh vực → Kỹ năng → Mục tiêu)

- Ngày: 2026-12-14
- Nhánh làm việc: tiếp trên `claude/perf-bugfix` (worktree `..\HVEDU_claude_wt`) — bản sửa hiệu năng chưa merge, tính năng này dựa trên cache mới của nó.
- Nguồn dữ liệu: `C:\Users\hien.do\Downloads\DANH SÁCH MỤC TIÊU (14-12).xlsx`
- Trạng thái: **chờ duyệt**

---

## 1. Mục đích & lý do

Trung tâm vừa soạn lại toàn bộ ngân hàng mục tiêu (15 lĩnh vực, ~235 kỹ năng, 552 mục tiêu), sắp theo **thứ tự can thiệp từ dễ đến khó** trong từng kỹ năng. Hiện app chỉ có 2 tầng (Lĩnh vực → bảng mục tiêu lọc theo "Level"), nên giáo viên phải dò trong bảng dài để chọn.

Muốn:
1. **Thay toàn bộ** ngân hàng cũ (17 lĩnh vực, 954 mục tiêu) bằng bản mới.
2. Giáo viên **chọn theo 3 bước đúng thứ tự**: Lĩnh vực → Kỹ năng → Mục tiêu (vd. *4. Tiền học đường → Viết → Tập viết các nét cơ bản*).
3. Khi **thêm mục tiêu mới** cũng đi theo cấu trúc đó; **các cô (giáo viên) được thêm, sửa, xóa** mục tiêu và kỹ năng, vì ngân hàng sẽ thay đổi liên tục.
4. Antigravity có đủ hướng dẫn để deploy đúng.

Về sau ngân hàng này là nền cho báo cáo tiến bộ theo lĩnh vực/kỹ năng (radar, so sánh tháng) — nên kỹ năng phải có **mã cố định** (đã chọn phương án A).

## 2. Mục tiêu / Không làm / Tuyệt đối tránh

**Mục tiêu**
- Dữ liệu 3 tầng có thứ tự: `fields` → `skills` (mới) → `targets`.
- Nhập 552 mục tiêu mới đúng thứ tự file, có sửa 3 chỗ lệch nhóm (§6.2).
- Màn hình chọn mục tiêu theo 3 bước; tìm kiếm vẫn dùng được.
- Giáo viên + Admin: thêm / sửa / ẩn (xóa mềm) / đổi thứ tự kỹ năng và mục tiêu. Admin khôi phục được mục đã ẩn.
- KH/BC/Word sắp xếp theo Lĩnh vực → Kỹ năng → Mục tiêu.

**Không làm (lần này)**
- Không tạo ảnh minh họa bằng AI. Lĩnh vực giữ ảnh có sẵn; kỹ năng/mục tiêu chỉ có chữ.
- Không làm màn hình "nhập Excel" trong app (dùng script cho lần nhập này).
- Không làm báo cáo radar/% đạt (việc sau, dựa trên nền này).
- Không cho giáo viên thêm/sửa **lĩnh vực** (vẫn chỉ Admin).

**Tuyệt đối tránh**
- KH/BC cũ bị mất hoặc đổi tên mục tiêu sau khi thay ngân hàng hay sau khi cô sửa mục tiêu.
- Giáo viên thấy lẫn mục tiêu cũ với mục tiêu mới khi chọn.
- Vượt hạn mức Firebase miễn phí (Spark: 50.000 lượt đọc / 20.000 lượt ghi mỗi ngày) vì mỗi lần một cô sửa ngân hàng mà mọi máy tải lại cả nghìn mục tiêu.
- Quản lý-only (`managerIds` không thuộc `teacherIds`) sửa được ngân hàng — trái quy tắc RBAC.

## 3. Ràng buộc

- 0đ: Vercel + Firebase Spark + Cloudinary. Không Cloud Functions.
- Mọi ghi Firestore phải chạm `Meta/{collection}`; `fn.js` và `localStore.ts` phải giống nhau (CLAUDE.md quy tắc 3, 4, 10).
- Rules: không dùng `is list` trên `resource.data` trong `allow read`; `hasOnlyAllowedFields` phải liệt kê mọi trường mới.
- Git/deploy do Antigravity làm (Claude không commit/push).
- Dữ liệu chương trình can thiệp là tài sản của trung tâm: **không commit file dữ liệu mục tiêu vào git** (repo có thể công khai).

## 4. Phương án đã cân nhắc

| | Cách làm | Được | Mất |
|---|---|---|---|
| **A (đã chọn)** | Collection `skills` riêng (fieldId, name, order, archived); `targets.skillId` | Đổi tên/đổi thứ tự kỹ năng sửa 1 chỗ; mã cố định cho báo cáo sau này; không bị tách nhóm vì gõ lệch | Thêm collection, rules, Meta, cache |
| B | Kỹ năng là chuỗi trên từng mục tiêu (như `title` hiện nay) | Nhanh | Đổi tên = sửa hàng loạt; gõ lệch thành 2 nhóm; khó đổi thứ tự kỹ năng |
| C | Chỉ thêm bước chọn trên giao diện, không đổi dữ liệu | Nhanh nhất | Không đáp ứng việc cô thêm/sửa kỹ năng |

Người dùng chọn **A** (2026-12-14).

## 5. Thiết kế

### 5.1 Dữ liệu

**`fields/{fieldId}`** — thêm:
- `order: number` (1..15 theo số sheet), `archived?: boolean`, `updateAt`.
- Đổi tên/mô tả theo sheet tổng quan. Lĩnh vực `6rcljcLc1hJnsPugnTJH` đổi tên thành **"Giác quan"** (sheet 11 gồm 5 giác quan). *(quyết định của Claude)*
- `1pTeKHmQVYVZt2UjfCc3` (Giác quan thị giác) và `Il8L9AKjZEI0v8ekQDhy` (Giác quan thính giác): `archived: true` (giữ để KH cũ còn hiện tên).
- Thứ tự hiển thị lấy từ `order`, bỏ mảng cứng `fieldOrder` (giữ làm dự phòng khi thiếu `order`).
- Icon/màu lĩnh vực gán **theo id** (không theo tên) trong `constants/info.ts`.

**`skills/{skillId}`** — mới:
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `fieldId` | string | lĩnh vực cha |
| `name` | string | 1–300 ký tự |
| `order` | number | thứ tự trong lĩnh vực (giãn cách 1000, xem §5.4) |
| `archived` | boolean | xóa mềm |
| `createdById`, `updateById` | string | uid người tạo / sửa cuối |
| `createAt`, `updateAt` | Timestamp | `updateAt` bắt buộc khi ghi (dùng cho đồng bộ tăng dần) |

**`targets/{targetId}`** — thêm `skillId`, `archived`, `createdById`, `updateById`; `order` = thứ tự trong kỹ năng (giãn cách 1000); `content` = "Cách thực hiện". Các trường cũ `level`, `levelString`, `title` giữ nguyên trên dữ liệu cũ, **không dùng cho mục tiêu mới**.

**Ảnh chụp tên vào KH/BC (chống đổi lịch sử)** — khi tạo/sửa KH (`createPlanFromCarts`, `updatePlanFromCarts`) server đọc lại targets + skills và ghi vào mỗi `planTask`: `targetName`, `skillId`, `skillName`, `fieldId`. `createReportFromPlan` chép các trường này sang `reportTask`. Màn hình/Word **ưu tiên trường chụp**, thiếu thì tra ngân hàng (dữ liệu cũ). Thêm các trường này vào `hasOnlyAllowedFields` của `planTasks`, `reportTasks` trong rules (nếu không, mọi lần client cập nhật dòng KH/BC sẽ bị từ chối).

**`Meta/skills`** — mới.

### 5.2 Đồng bộ tăng dần cho `targets` và `skills`

Vấn đề: ~1.000+ mục tiêu; mỗi lần một cô sửa 1 mục tiêu, `Meta/targets` đổi → mọi máy đang mở tải lại toàn bộ → vài lần sửa/ngày là vượt 50.000 lượt đọc.

Cách làm: mở rộng `useMetaQuery`/`metaCache` với chế độ **delta** cho 2 collection này:
- Lần đầu: tải toàn bộ, lưu cache + `syncedAt` = `updateAt` lớn nhất trong dữ liệu (thời gian server).
- Khi Meta đổi: chỉ query `where("updateAt", ">=", syncedAt)`, gộp theo `id` vào cache.
- Vì vậy **app không bao giờ xóa cứng** target/skill (chỉ `archived: true`), mọi ghi phải đặt `updateAt: serverTimestamp()`.
- Khi script nhập dữ liệu xóa cứng/đổi lớn, nó ghi `Meta/{targets|skills}.resetAt`; client thấy `resetAt` mới hơn cache thì tải lại toàn bộ một lần.

### 5.3 Quyền

| Hành động | Admin | Người có `role: teacher` (kể cả khi chỉ là quản lý của trẻ đang mở) | `role: manager` |
|---|---|---|---|
| Xem ngân hàng (mục chưa ẩn) | ✔ | ✔ | ✔ |
| Thêm / sửa / ẩn / đổi thứ tự **kỹ năng, mục tiêu** | ✔ | ✔ | ✘ |
| Xem & khôi phục mục đã ẩn | ✔ | ✘ | ✘ |
| Thêm / sửa / ẩn **lĩnh vực** | ✔ | ✘ | ✘ |
| Xóa cứng | ✘ (chỉ script admin) | ✘ | ✘ |

Ghi chú: quyền ngân hàng không gắn với trẻ, nên dùng `role in ['admin','teacher']`. Người `role: teacher` mà chỉ là quản lý của một số trẻ vẫn sửa được ngân hàng — vì "quản lý-only" là quan hệ theo trẻ, còn ngân hàng là chung. Rules: `targets`/`skills` create/update cho `isAdmin() || isTeacher()` với validate trường; `delete` chỉ `isAdmin()` (app không gọi). Giáo viên không được đặt `archived: false` cho mục đã ẩn (khôi phục chỉ Admin).

### 5.4 Màn hình

**Ngân hàng (`/home/:childId/bank`)** — lưới 15 lĩnh vực theo `order`, có số thứ tự: "4. Tiền học đường · 13 kỹ năng · 41 mục tiêu · ✔2 đã chọn".

**Lĩnh vực (`bank/:bankId`) — bước 2: chọn kỹ năng**
```
← Ngân hàng      4. Tiền học đường                    [🔍 Tìm trong lĩnh vực] [+ Kỹ năng]
┌──────────────────────────────────────────────────────────────┐
│ 1. Viết                                   10 mục tiêu  ✔2  › │
│ 2. Nhận biết 29 chữ cái, 11 chữ ghép...    3 mục tiêu      › │
│ 3. Ghép âm                                 1 mục tiêu      › │
│ ...                                                          │
└──────────────────────────────────────────────────────────────┘
```
**Kỹ năng (`bank/:bankId/:skillId`) — bước 3: chọn mục tiêu** (thứ tự theo `order`)
```
← 4. Tiền học đường     Viết  (‹ Kỹ năng trước | Kỹ năng sau ›)        [+ Mục tiêu]
 1  Tập viết các nét cơ bản: nét ngang→dọc→xiên→móc→cong      [Chọn]   ⋮
    Cách thực hiện: Cô viết mẫu các nét và cho bé luyện viết…
 2  Tập viết 29 chữ cái                                       [✔ Đã chọn] ⋮
 ...
```
- `⋮` (Admin + giáo viên): Sửa · Lên · Xuống · Ẩn. Ẩn có hộp xác nhận ghi rõ "KH/BC cũ vẫn giữ mục tiêu này".
- Kỹ năng cũng có `⋮`: Đổi tên · Lên · Xuống · Ẩn (ẩn kỹ năng = ẩn luôn các mục tiêu trong đó khỏi danh sách chọn).
- Tìm kiếm ở bước 2 tìm trên mọi mục tiêu của lĩnh vực, kết quả **nhóm theo kỹ năng**. Nút "Chỉ đã chọn" giữ như hiện nay.
- Bỏ bộ lọc "Level" và cột "Cấp độ".
- Đổi thứ tự bằng nút Lên/Xuống (dễ dùng trên điện thoại hơn kéo thả). `order` giãn cách 1000; chèn/đổi chỗ chỉ ghi 1–2 tài liệu; khi khoảng cách cạn thì đánh số lại cả kỹ năng (hiếm).
- Admin có công tắc "Hiện mục đã ẩn" để khôi phục.
- Hai quyền tách riêng *(quyết định của Claude)*:
  - **Chọn mục tiêu cho trẻ** (`canTeachChild` = Admin hoặc giáo viên phụ trách trẻ): như hiện tại — quản lý-only của trẻ chỉ thấy "Chỉ xem".
  - **Sửa ngân hàng** (`canEditBank` = `role` là `admin` hoặc `teacher`): không phụ thuộc trẻ đang mở, vì ngân hàng dùng chung. Người `role: teacher` đang xem một trẻ mà mình chỉ quản lý vẫn thấy Sửa / Lên / Xuống / Ẩn / + Kỹ năng / + Mục tiêu.

**Modal thêm/sửa mục tiêu** — chọn Lĩnh vực (mặc định lĩnh vực đang xem) → chọn Kỹ năng (hoặc "+ Kỹ năng mới" ngay trong modal) → Tên mục tiêu (bắt buộc) → Cách thực hiện → Vị trí (mặc định cuối kỹ năng). Bỏ ô Level/Title.

**Modal kỹ năng** — Tên, Lĩnh vực; dùng cho thêm và đổi tên.

**KH / BC / Word / Giỏ mục tiêu** — sắp xếp: lĩnh vực (`order`) → kỹ năng (`order`) → mục tiêu (`order`). Trên trang chi tiết KH/BC và thẻ giỏ: hiện tên kỹ năng nhỏ phía trên tên mục tiêu. Word: giữ cột hiện tại, chỉ đổi thứ tự dòng; cột "Mục tiêu" ghi "Kỹ năng: …" xuống dòng rồi tên mục tiêu. *(quyết định của Claude)*

**Mục tiêu cũ trong giỏ** — thẻ hiện nhãn "Mục tiêu cũ" và vẫn xóa được; server **từ chối** tạo KH có mục tiêu đã ẩn (báo lỗi rõ để cô bỏ ra).

### 5.5 Backend (`fn.js` + `localStore.ts`)

- `createPlanFromCarts` / `updatePlanFromCarts`: đọc targets (và skills) bằng `getAllDocs`; ghi trường chụp (§5.1). Chạm thêm Meta như cũ.
- **Mục tiêu đã ẩn — giữ cho dòng cũ, chặn dòng mới** *(quyết định của Claude, theo mục "Tuyệt đối tránh")*: khi sửa KH, client gửi lại mọi dòng đang có dưới dạng "cart". Server phân biệt:
  - dòng **đã có** trong KH (khớp `targetId` của planTask hiện tại): giữ nguyên, kể cả khi mục tiêu đã bị ẩn; dùng tên/kỹ năng/lĩnh vực **đã chụp** trên planTask (chưa có thì lấy từ ngân hàng, kể cả bản đã ẩn), không đọc lại tên mới;
  - dòng **mới thêm** từ giỏ: từ chối nếu mục tiêu không tồn tại hoặc `archived`, báo lỗi ghi rõ tên mục tiêu để cô bỏ ra.
  - Nhờ vậy KH đang chờ duyệt tạo trước đợt nhập, hoặc có mục tiêu bị cô khác ẩn sau đó, vẫn sửa và lưu bình thường.
- `createReportFromPlan`: chép trường chụp từ planTask.
- Không cần action mới cho thêm/sửa/ẩn ngân hàng: client ghi thẳng qua `addDocData`/`updateDocData` (đã chạm Meta), rules kiểm tra.
- `localStore.ts`: thêm collection `skills`, cùng kiểm tra quyền và cùng dạng dữ liệu trả về.

### 5.6 Nhập dữ liệu (script cho Antigravity)

1. `firebase/scripts/data/target_bank_v2.json` — dữ liệu đã chuẩn hóa từ Excel (đã áp các sửa ở §6.2). Thư mục `firebase/scripts/data/` **được thêm vào `.gitignore`** (dữ liệu nằm trên máy, không lên git).
2. `firebase/scripts/import_target_bank_v2.js`:
   - `--dry-run` (mặc định): in số lĩnh vực/kỹ năng/mục tiêu sẽ tạo; số mục tiêu cũ đang được dùng bởi `carts`, `planTasks`, `reportTasks`, `reportSaveds` (sẽ **ẩn**) và số không ai dùng (sẽ **xóa cứng**); số giỏ đang chứa mục tiêu cũ; số KH đang **chờ duyệt** có mục tiêu cũ (vẫn sửa được, xem §5.5).
   - `--apply`: cập nhật 15 lĩnh vực + ẩn 2 lĩnh vực cũ; tạo skills + targets mới với id mới; ẩn/xóa mục tiêu cũ như trên; ghi theo lô ≤ 400; chạm `Meta/fields`, `Meta/skills`, `Meta/targets` kèm `resetAt`.
   - Chạy lại không tạo trùng (đánh dấu `importBatch: "2026-12-14"` và bỏ qua nếu đã có).
3. Khôi phục: trước `--apply`, script xuất bản sao `fields`/`targets` hiện tại ra `firebase/scripts/data/backup_<thời gian>.json`.

### 5.7 Thứ tự deploy (Antigravity)

1. Merge `claude/perf-bugfix` (đã gồm tính năng này) vào `main` theo 06 §0.
2. Deploy rules: `npx.cmd -y firebase-tools@latest deploy --only firestore:rules --project hvedu-hyvong` (trong `firebase/`).
3. Deploy index nếu `firestore.indexes.json` có thay đổi (query `skills` theo `fieldId` + `order`).
4. `git push` → Vercel.
5. `node import_target_bank_v2.js --dry-run` → đọc báo cáo cho người dùng → `--apply`.
6. Kiểm tra trên web: 15 lĩnh vực, đúng thứ tự; mở 4. Tiền học đường → Viết thấy 10 mục tiêu đúng thứ tự.

Tất cả ghi vào `docs/claude-knowledge/05` (changelog + "Deploy needed") và `06` (quy trình nhập ngân hàng).

## 6. Dữ liệu từ Excel

### 6.1 Cách đọc
- Sheet tổng quan: tên, mô tả, mã lĩnh vực. Sheet `n.Tên`: thứ tự = n (sheet "14. Ngôn ngữ hiểu" đứng trước "13.Tự phục vụ" trong file nhưng vẫn xếp theo số).
- Cột A = Kỹ năng, B = Mục tiêu, C = Cách thực hiện. Ô gộp được trải ra; nhiều dòng "Cách thực hiện" của cùng một mục tiêu nối bằng xuống dòng. Dòng trống bỏ qua.
- Kết quả: 15 lĩnh vực, 552 mục tiêu.

### 6.2 Sửa nhóm bị lệch (Claude đề xuất, người dùng không phản đối — cần cô kiểm tra lại trên web sau khi nhập)
1. **4. Tiền học đường, dòng 20–31** (ô Kỹ năng lệch xuống 1 dòng):
   - "Đọc đoạn văn ngắn" → **Đọc từ, câu, đoạn văn ngắn**
   - "Nghe‑viết tiếng, từ đơn", "Nghe‑viết từ ghép", "Nghe‑viết câu ngắn 3‑5 từ" → **Chính tả**
   - "Trả lời câu hỏi trong đoạn văn 2‑4 câu" → **Luyện đọc hiểu**
   - "Nhận biết các số 1‑20", "Nhận biết dấu > < =", "Phân biệt và lựa chọn ít hơn nhiều hơn", "So sánh ít nhiều giữa 2 nhóm đối tượng" → **Nhận biết số, dấu**
   - "Ghép đúng lượng tương ứng với số bằng thẻ tranh", "Lấy lượng tương ứng với số cho trước", "Giơ số ngón tay tương ứng với số cô yêu cầu" → **Lượng tương ứng với số từ 1‑10**
   - Từ "Cộng trong phạm vi 5" trở xuống giữ nguyên như file.
2. **11. Giác quan**: **Xúc giác** = Chấp nhận tiếp xúc nhẹ, Khám phá chất liệu quen thuộc (4 dòng cách thực hiện), Trải nghiệm xúc giác; **Thính giác** = Điều chỉnh âm lượng, Nghe âm thanh qua thiết bị, Khám phá âm thanh xung quanh; Thị giác / Khứu giác / Vị giác mỗi kỹ năng 1 mục tiêu.
3. **12. Kỹ năng bắt chước**: dòng 45–66 (12 mục tiêu, từ "Bắt chước các nguyên âm…" đến "Bắt chước câu ngắn trong nhiều tình huống…") → **Bắt chước phát âm**; "Bắt chước hành động" còn 9 mục tiêu.

## 7. Để người làm tự quyết
- Tên component/file, CSS, biểu tượng nút; dùng route con hay state cho bước 3 (miễn nút Back của trình duyệt quay lại bước 2).
- Cách viết parser (Python hay Node) miễn ra đúng JSON ở §5.6 và đúng §6.
- Chi tiết thuật toán đánh số lại `order` khi cạn khoảng.
- Cách hiển thị "Mục tiêu cũ" trên thẻ giỏ.
- Có tách `TargetPage` thành 2 component hay không.
