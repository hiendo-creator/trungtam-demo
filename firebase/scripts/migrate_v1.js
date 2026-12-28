/**
 * HVEDU v1.0 Migration Script
 * ------------------------------------------------------------
 * 1. Đọc serviceAccountKey.json (tải từ Firebase Console -> Project Settings -> Service accounts)
 * 2. Tạo toàn bộ 15 tài khoản Firebase Authentication GIỮ NGUYÊN UID gốc từ HVEDU_Firestore_Full.json
 * 3. Upload 140 ảnh đại diện từ avatars_2026-11-30_15_34/{children,teacher} lên Cloudinary mới (nếu cấu hình .env)
 * 4. Import toàn bộ 10 collections vào Firestore (chuyển đúng Timestamp) + bổ sung lĩnh vực "Suy đoán tâm trí"
 * 5. Khởi tạo Meta/* để client caching hoạt động ngay
 *
 * Cách chạy:
 *   cd firebase/scripts
 *   npm install
 *   # Copy serviceAccountKey.json vào firebase/scripts/
 *   # (Tuỳ chọn) Copy .env.example -> .env và điền thông tin Cloudinary
 *   npm run migrate
 */

const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const admin = require("firebase-admin");
const cloudinary = require("cloudinary").v2;

const ROOT_DIR = path.resolve(__dirname, "../..");
const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");
const BACKUP_JSON_PATH = path.join(ROOT_DIR, "firebase/firestore/HVEDU_Firestore_Full.json");
const AVATARS_DIR = path.join(ROOT_DIR, "avatars_2026-11-30_15_34");
const DEFAULT_PASSWORD = process.env.DEFAULT_USER_PASSWORD || "HyVong@2026";

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
  console.error("❌ Không tìm thấy file:", SERVICE_ACCOUNT_PATH);
  console.error("👉 Hãy tải Service Account Key từ Firebase Console -> Project Settings -> Service accounts -> Generate new private key, đổi tên thành serviceAccountKey.json và đặt vào thư mục firebase/scripts/");
  process.exit(1);
}

if (!fs.existsSync(BACKUP_JSON_PATH)) {
  console.error("❌ Không tìm thấy file backup:", BACKUP_JSON_PATH);
  process.exit(1);
}

const serviceAccount = require(SERVICE_ACCOUNT_PATH);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const auth = admin.auth();

const hasCloudinary =
  Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
  Boolean(process.env.CLOUDINARY_API_KEY) &&
  Boolean(process.env.CLOUDINARY_API_SECRET);

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

function convertValue(val) {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(convertValue);
  if (typeof val === "object") {
    if (val.__type === "Timestamp" && typeof val.seconds === "number") {
      return new admin.firestore.Timestamp(val.seconds, val.nanoseconds || 0);
    }
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = convertValue(v);
    }
    return out;
  }
  return val;
}

function findLocalAvatarFile(folderName, docId) {
  const dir = path.join(AVATARS_DIR, folderName);
  if (!fs.existsSync(dir)) return null;
  const exts = [".jpg", ".jpeg", ".png", ".webp"];
  for (const ext of exts) {
    const candidate = path.join(dir, `${docId}${ext}`);
    if (fs.existsSync(candidate)) return candidate;
  }
  // Fallback: match filename containing docId
  const files = fs.readdirSync(dir);
  const match = files.find((f) => f.startsWith(docId));
  return match ? path.join(dir, match) : null;
}

async function uploadAvatars(folderName, cloudFolder, docsMap) {
  const uploadedUrls = {};
  if (!hasCloudinary) {
    console.log(`⏭️  Bỏ qua upload ảnh ${folderName} (chưa điền CLOUDINARY_* trong firebase/scripts/.env).`);
    return uploadedUrls;
  }

  const ids = Object.keys(docsMap || {});
  console.log(`☁️  Đang upload ảnh đại diện ${folderName} (${ids.length} hồ sơ)...`);
  let ok = 0;
  let skipped = 0;

  for (const id of ids) {
    const filePath = findLocalAvatarFile(folderName, id);
    if (!filePath) {
      skipped++;
      continue;
    }
    try {
      const res = await cloudinary.uploader.upload(filePath, {
        folder: cloudFolder,
        public_id: id,
        overwrite: true,
        resource_type: "image",
      });
      uploadedUrls[id] = res.secure_url;
      ok++;
    } catch (err) {
      console.warn(`   ⚠️ Upload lỗi [${folderName}/${id}]:`, err.message);
    }
  }
  console.log(`   ✅ Upload ${folderName}: thành công ${ok}, bỏ qua ${skipped}`);
  return uploadedUrls;
}

async function createAuthUsers(usersMap) {
  console.log("\n👤 Bước 1: Tạo tài khoản Firebase Authentication (giữ nguyên UID gốc)...");
  const entries = Object.entries(usersMap || {});
  let created = 0;
  let existed = 0;
  let failed = 0;

  for (const [uid, wrapper] of entries) {
    const data = wrapper.__data || wrapper;
    const email = (data.email || "").trim();
    if (!email) {
      console.warn(`   ⚠️ Bỏ qua user ${uid} vì thiếu email`);
      continue;
    }

    try {
      await auth.getUser(uid);
      existed++;
      console.log(`   ↺ Đã tồn tại: ${email} (UID: ${uid})`);
    } catch (err) {
      if (err.code !== "auth/user-not-found") {
        failed++;
        console.error(`   ❌ Lỗi kiểm tra ${email}:`, err.message);
        continue;
      }
      try {
        await auth.createUser({
          uid,
          email,
          password: DEFAULT_PASSWORD,
          displayName: data.fullName || "",
          emailVerified: true,
        });
        created++;
        console.log(`   ✅ Đã tạo: ${email} (UID: ${uid}, role: ${data.role || "teacher"})`);
      } catch (createErr) {
        failed++;
        console.error(`   ❌ Lỗi tạo ${email}:`, createErr.message);
      }
    }
  }

  console.log(`   Tổng kết Auth: tạo mới ${created}, đã có ${existed}, lỗi ${failed}`);
  if (created > 0) {
    console.log(`   🔑 Mật khẩu mặc định cho tài khoản mới: ${DEFAULT_PASSWORD}`);
  }
}

async function importFirestore(rawBackup, teacherAvatarUrls, childAvatarUrls) {
  console.log("\n📦 Bước 3: Import dữ liệu vào Cloud Firestore...");
  const collections = Object.keys(rawBackup);

  // Đảm bảo có sẵn lĩnh vực mới "Suy đoán tâm trí"
  if (rawBackup.fields && !rawBackup.fields.suyDoanTamTriField01) {
    const nowSec = Math.floor(Date.now() / 1000);
    rawBackup.fields.suyDoanTamTriField01 = {
      __data: {
        name: "Suy đoán tâm trí",
        desc: "Giúp trẻ nhận biết, hiểu và dự đoán cảm xúc, suy nghĩ, mong muốn và góc nhìn của người khác trong giao tiếp xã hội.",
        createAt: { __type: "Timestamp", seconds: nowSec, nanoseconds: 0 },
        updateAt: { __type: "Timestamp", seconds: nowSec, nanoseconds: 0 },
      },
      __subcollections: {},
    };
  }

  const metaCols = new Set();

  for (const colName of collections) {
    const docsMap = rawBackup[colName] || {};
    const entries = Object.entries(docsMap);
    console.log(`   📄 Collection "${colName}": ${entries.length} documents...`);

    const BATCH_LIMIT = 400;
    for (let i = 0; i < entries.length; i += BATCH_LIMIT) {
      const slice = entries.slice(i, i + BATCH_LIMIT);
      const batch = db.batch();

      for (const [docId, wrapper] of slice) {
        const rawData = wrapper.__data || wrapper;
        const data = convertValue(rawData);

        if (colName === "users" && teacherAvatarUrls[docId]) {
          data.avatar = teacherAvatarUrls[docId];
        }
        if (colName === "children") {
          if (childAvatarUrls[docId]) {
            data.avatar = childAvatarUrls[docId];
          }
          if (!Array.isArray(data.managerIds)) {
            data.managerIds = [];
          }
        }

        const ref = db.collection(colName).doc(docId);
        batch.set(ref, data, { merge: true });
      }

      await batch.commit();
    }

    if (colName !== "Meta") {
      metaCols.add(colName);
    }
  }

  // Khởi tạo / cập nhật Meta/* để app load cache sạch
  console.log("   🔄 Cập nhật Meta timestamps...");
  const metaBatch = db.batch();
  const requiredMeta = [
    ...Array.from(metaCols),
    "users",
    "children",
    "fields",
    "targets",
    "interventions",
    "plans",
    "planTasks",
    "reports",
    "reportTasks",
    "reportSaveds",
    "carts",
    "comments",
  ];
  for (const m of new Set(requiredMeta)) {
    metaBatch.set(
      db.collection("Meta").doc(m),
      { lastUpdated: admin.firestore.FieldValue.serverTimestamp() },
      { merge: true }
    );
  }
  await metaBatch.commit();
}

async function main() {
  console.log("==============================================");
  console.log("   HVEDU v1.0 - FIREBASE MIGRATION SCRIPT     ");
  console.log("==============================================");

  const rawBackup = JSON.parse(fs.readFileSync(BACKUP_JSON_PATH, "utf8"));

  await createAuthUsers(rawBackup.users);

  console.log("\n🖼️  Bước 2: Upload ảnh đại diện lên Cloudinary...");
  const teacherAvatarUrls = await uploadAvatars(
    "teacher",
    "HVEdu/avatars/teachers",
    rawBackup.users
  );
  const childAvatarUrls = await uploadAvatars(
    "children",
    "HVEdu/avatars/children",
    rawBackup.children
  );

  await importFirestore(rawBackup, teacherAvatarUrls, childAvatarUrls);

  console.log("\n🎉 HOÀN TẤT MIGRATION HVEDU v1.0!");
  console.log("👉 Tiếp theo: chạy `firebase deploy` trong thư mục `firebase/` và deploy `client/` lên Vercel.");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Migration thất bại:", err);
  process.exit(1);
});
