/**
 * Upload toàn bộ 140 ảnh đại diện từ avatars_2026-11-30_15_34/{teacher,children}
 * lên Firebase Storage (bucket mặc định của project) và cập nhật URL mới vào Firestore.
 *
 * Cách chạy:
 *   node upload_avatars_storage.js
 */

const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const admin = require("firebase-admin");

const ROOT_DIR = path.resolve(__dirname, "../..");
const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");
const AVATARS_DIR = path.join(ROOT_DIR, "avatars_2026-11-30_15_34");

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
  console.error("❌ Không tìm thấy serviceAccountKey.json trong firebase/scripts/");
  process.exit(1);
}

const serviceAccount = require(SERVICE_ACCOUNT_PATH);
const projectId = serviceAccount.project_id;
const storageBucket =
  process.env.FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`;

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  storageBucket,
});

const db = admin.firestore();
const bucket = admin.storage().bucket();

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

function findAvatarFile(localFolder, docId) {
  const dir = path.join(AVATARS_DIR, localFolder);
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir);
  const match = files.find(
    (f) =>
      f === `${docId}.jpg` ||
      f === `${docId}.jpeg` ||
      f === `${docId}.png` ||
      f === `${docId}.webp` ||
      f.startsWith(`${docId}.`) ||
      f.startsWith(docId)
  );
  return match ? path.join(dir, match) : null;
}

async function uploadCollectionAvatars(collectionName, localFolder, storageFolder) {
  const snap = await db.collection(collectionName).get();
  console.log(`\n🖼️  Đang upload ảnh ${collectionName} (${snap.size} hồ sơ) lên gs://${bucket.name}/avatars/${storageFolder}/...`);

  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  const batchUpdates = [];

  for (const docSnap of snap.docs) {
    const docId = docSnap.id;
    const localFile = findAvatarFile(localFolder, docId);
    if (!localFile) {
      skipped++;
      continue;
    }

    try {
      const buffer = fs.readFileSync(localFile);
      const contentType = getContentType(localFile);
      const token = randomUUID();
      const destPath = `avatars/${storageFolder}/${docId}`;

      await bucket.file(destPath).save(buffer, {
        resumable: false,
        contentType,
        metadata: {
          contentType,
          cacheControl: "public, max-age=31536000",
          metadata: {
            firebaseStorageDownloadTokens: token,
          },
        },
      });

      const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(
        destPath
      )}?alt=media&token=${token}`;

      batchUpdates.push({ ref: docSnap.ref, url: downloadUrl });
      uploaded++;
    } catch (err) {
      failed++;
      console.error(`   ❌ Lỗi upload ${collectionName}/${docId}:`, err.message);
    }
  }

  for (let i = 0; i < batchUpdates.length; i += 400) {
    const batch = db.batch();
    for (const item of batchUpdates.slice(i, i + 400)) {
      batch.update(item.ref, {
        avatar: item.url,
        updateAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  await db.collection("Meta").doc(collectionName).set(
    { lastUpdated: admin.firestore.FieldValue.serverTimestamp() },
    { merge: true }
  );

  console.log(
    `   ✅ ${collectionName}: upload thành công ${uploaded}, không có file local ${skipped}, lỗi ${failed}`
  );
}

async function main() {
  const [exists] = await bucket.exists();
  if (!exists) {
    console.error(`❌ Bucket "${bucket.name}" chưa tồn tại!`);
    console.error(
      `👉 Hãy mở https://console.firebase.google.com/project/${projectId}/storage bấm "Get started" (chọn Singapore asia-southeast1) để kích hoạt Firebase Storage trước.`
    );
    process.exit(1);
  }

  await uploadCollectionAvatars("users", "teacher", "teachers");
  await uploadCollectionAvatars("children", "children", "children");

  console.log("\n🎉 Đã chuyển toàn bộ ảnh đại diện sang Firebase Storage và cập nhật Firestore!");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Upload thất bại:", err);
  process.exit(1);
});
