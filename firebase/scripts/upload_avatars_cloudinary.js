/**
 * Upload toàn bộ 140 ảnh đại diện từ avatars_2026-11-30_15_34/{teacher,children}
 * lên Cloudinary mới của trung tâm và cập nhật URL mới vào Firestore (hvedu-hyvong).
 */

const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const admin = require("firebase-admin");
const cloudinary = require("cloudinary").v2;

const ROOT_DIR = path.resolve(__dirname, "../..");
const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");
const AVATARS_DIR = path.join(ROOT_DIR, "avatars_2026-11-30_15_34");

const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

if (!cloudName || !apiKey || !apiSecret) {
  console.error("❌ Thiếu CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY hoặc CLOUDINARY_API_SECRET trong firebase/scripts/.env");
  process.exit(1);
}

cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });

const serviceAccount = require(SERVICE_ACCOUNT_PATH);
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

function findAvatarFile(localFolder, docId, avatarUrl) {
  const dir = path.join(AVATARS_DIR, localFolder);
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir);
  const urlBase = avatarUrl
    ? decodeURIComponent(String(avatarUrl).split("?")[0].split("/").pop() || "").replace(/\.[^.]+$/, "")
    : "";

  const match = files.find((f) => {
    const stem = path.parse(f).name;
    return stem === docId || (urlBase && stem === urlBase);
  });
  return match ? path.join(dir, match) : null;
}

async function uploadCollection(collectionName, localFolder, cloudFolder) {
  const snap = await db.collection(collectionName).get();
  console.log(`\n☁️  Đang upload ảnh ${collectionName} (${snap.size} hồ sơ) lên Cloudinary (${cloudFolder})...`);
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  const updates = [];

  for (const docSnap of snap.docs) {
    const data = docSnap.data() || {};
    const filePath = findAvatarFile(localFolder, docSnap.id, data.avatar);
    if (!filePath) {
      skipped++;
      continue;
    }
    try {
      const res = await cloudinary.uploader.upload(filePath, {
        folder: cloudFolder,
        public_id: docSnap.id,
        overwrite: true,
        resource_type: "image",
      });
      updates.push({ ref: docSnap.ref, url: res.secure_url });
      uploaded++;
    } catch (err) {
      failed++;
      console.error(`   ❌ Lỗi ${collectionName}/${docSnap.id}:`, err.message);
    }
  }

  for (let i = 0; i < updates.length; i += 400) {
    const batch = db.batch();
    for (const u of updates.slice(i, i + 400)) {
      batch.update(u.ref, {
        avatar: u.url,
        updateAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  await db.collection("Meta").doc(collectionName).set(
    { lastUpdated: admin.firestore.FieldValue.serverTimestamp() },
    { merge: true }
  );

  console.log(`   ✅ ${collectionName}: thành công ${uploaded}, bỏ qua ${skipped}, lỗi ${failed}`);
}

async function main() {
  await uploadCollection("users", "teacher", "HVEdu/avatars/teacher");
  await uploadCollection("children", "children", "HVEdu/avatars/children");
  console.log("\n🎉 HOÀN TẤT UPLOAD ẢNH ĐẠI DIỆN LÊN CLOUDINARY VÀ CẬP NHẬT FIRESTORE!");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Thất bại:", err);
  process.exit(1);
});
