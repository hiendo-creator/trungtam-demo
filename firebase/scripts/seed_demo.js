/**
 * Trung Tâm Demo — Complete Firebase Seed Script
 * ----------------------------------------------------------------------
 * 1. Creates 8 Firebase Auth accounts (password: Demo@06) + Firestore `users/{uid}`
 *    - Admin Demo (admin@trungtamdemo.vn, role: admin)
 *    - Phạm Thị Linh (ctsngoisaoxanh22@gmail.com, role: admin, position: Quản lý)
 *    - 6 Teachers (role: teacher)
 * 2. Creates 31 children in Firestore `children/{id}` assigned to their teachers
 *    and managed by Phạm Thị Linh.
 * 3. Imports live target bank (`fields`, `skills`, `targets`) and `interventions`
 *    exported from Hy Vọng (`data/hyvong_bank_export.json`).
 * 4. Touches all `Meta/*` docs so client cache loads fresh immediately.
 *
 * Usage:
 *   node seed_demo.js           # dry run
 *   node seed_demo.js --apply   # write to trungtam-demo-hvedu
 */
const fs = require("fs");
const path = require("path");
const admin = require(
  path.resolve(__dirname, "../../../HVEDU_30_11_2026/firebase/scripts/node_modules/firebase-admin"),
);

const SA_PATH = path.join(__dirname, "serviceAccountKey.json");
const BANK_PATH = path.join(__dirname, "data", "hyvong_bank_export.json");
const DEFAULT_PASSWORD = process.env.DEMO_PASSWORD || "Demo@06";
const APPLY = process.argv.includes("--apply");

const STAFF = [
  {
    key: "admin",
    fullName: "Quản trị viên Demo",
    shortName: "Admin",
    email: "admin@trungtamdemo.vn",
    role: "admin",
    position: "Quản trị viên",
    gender: "Nữ",
    contentEditor: true,
  },
  {
    key: "manager_linh",
    fullName: "Phạm Thị Linh",
    shortName: "Linh",
    email: "ctsngoisaoxanh22@gmail.com",
    role: "admin",
    position: "Quản lý",
    gender: "Nữ",
    contentEditor: true,
  },
  {
    key: "gv_thuy",
    fullName: "Phạm Thị Thuý",
    shortName: "Thuý",
    email: "anngoc2709@gmail.com",
    role: "teacher",
    position: "Giáo viên",
    gender: "Nữ",
  },
  {
    key: "gv_kyanh",
    fullName: "Nguyễn Thị Kỳ Anh",
    shortName: "Kỳ Anh",
    email: "ngkanh1325@gmail.com",
    role: "teacher",
    position: "Giáo viên",
    gender: "Nữ",
  },
  {
    key: "gv_thuhuong",
    fullName: "Nguyễn Thị Thu Hương",
    shortName: "Thu Hương",
    email: "huongnguyen.263744@gmail.com",
    role: "teacher",
    position: "Giáo viên",
    gender: "Nữ",
  },
  {
    key: "gv_thuylinh",
    fullName: "Trần Thị Thuỳ Linh",
    shortName: "Thuỳ Linh",
    email: "tranthithuylinhc6@gmail.com",
    role: "teacher",
    position: "Giáo viên",
    gender: "Nữ",
  },
  {
    key: "gv_phuongnhi",
    fullName: "Ngô Thị Phương Nhi",
    shortName: "Phương Nhi",
    email: "ngothiphuongnhi98@gmail.com",
    role: "teacher",
    position: "Giáo viên",
    gender: "Nữ",
  },
  {
    key: "gv_thuuyen",
    fullName: "Nguyễn Thị Thu Uyên",
    shortName: "Thu Uyên",
    email: "thuuyen@trungtamdemo.vn",
    role: "teacher",
    position: "Giáo viên",
    gender: "Nữ",
  },
];

const CHILDREN_BY_TEACHER = {
  gv_thuy: [
    "Nguyễn Đào Phương Ý",
    "Cao Minh Khánh",
    "Nguyễn Trường Minh",
    "Nguyễn Trọng Tình",
  ],
  gv_kyanh: [
    "Trần Quốc Việt",
    "Huỳnh Phạm Tuệ Lâm",
    "Tăng Khánh Hưng",
    "Trần Ngọc Anh Thư",
    "Nguyễn Lê Kim Thoa",
    "Trần Phúc Huy",
    "Trần Vĩnh Phát",
    "Trương Gia Long",
    "Phạm Thanh Phúc",
    "Vũ Hà My",
    "Lâm Ngọc Hà",
  ],
  gv_thuhuong: [
    "Nguyễn Khánh Thiện",
    "Nguyễn Ngọc Thiên An",
    "Nguyễn Hữu Lành",
    "Lê Minh Anh",
    "Lê Anh Vũ",
    "Lê Minh Thư",
    "Phạm Ngọc Duyên",
    "Đặng Hoàng Nhật Phong",
  ],
  gv_thuylinh: [
    "Trần Khôi Anh",
    "Phạm Hồng Châu",
    "Bùi Thiên Phúc",
    "Trương Phước Lộc",
  ],
  gv_phuongnhi: [
    "Lưu Huỳnh Tấn Phát",
    "Phạm Anh Phú",
  ],
  gv_thuuyen: [
    "Phạm Hoàng Minh Khang",
    "Nguyễn Đình Minh Khôi",
  ],
};

function convertValue(val) {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(convertValue);
  if (typeof val === "object") {
    if (val.__type === "Timestamp" && typeof val.seconds === "number") {
      return new admin.firestore.Timestamp(val.seconds, val.nanoseconds || 0);
    }
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = convertValue(v);
    return out;
  }
  return val;
}

function shortNameOfChild(fullName) {
  const parts = fullName.trim().split(/\s+/);
  return parts.length >= 2 ? parts.slice(-2).join(" ") : fullName;
}

async function main() {
  if (!fs.existsSync(BANK_PATH)) {
    throw new Error("Missing bank export: " + BANK_PATH);
  }
  const bank = JSON.parse(fs.readFileSync(BANK_PATH, "utf8"));
  const totalChildren = Object.values(CHILDREN_BY_TEACHER).reduce((s, a) => s + a.length, 0);

  console.log("==============================================");
  console.log("   TRUNG TAM DEMO — FIREBASE SEED SCRIPT      ");
  console.log("==============================================");
  console.log(`Mode          : ${APPLY ? "APPLY (WRITE)" : "DRY RUN"}`);
  console.log(`Staff accounts: ${STAFF.length}`);
  console.log(`Children      : ${totalChildren}`);
  console.log(`Fields        : ${Object.keys(bank.fields || {}).length}`);
  console.log(`Skills        : ${Object.keys(bank.skills || {}).length}`);
  console.log(`Targets       : ${Object.keys(bank.targets || {}).length}`);
  console.log(`Interventions : ${Object.keys(bank.interventions || {}).length}`);

  if (!APPLY) {
    console.log("\nDry run complete. Re-run with --apply to write.");
    process.exit(0);
  }

  if (!fs.existsSync(SA_PATH)) {
    throw new Error("Missing serviceAccountKey.json at " + SA_PATH);
  }
  const sa = require(SA_PATH);
  if (sa.project_id === "hvedu-hyvong") {
    throw new Error("SAFETY ABORT: serviceAccountKey.json points to hvedu-hyvong! Refusing to overwrite production!");
  }
  console.log("Target project:", sa.project_id);

  admin.initializeApp({ credential: admin.credential.cert(sa) });
  const db = admin.firestore();
  const auth = admin.auth();
  const now = admin.firestore.FieldValue.serverTimestamp();

  // 1. Create / update Auth users & Firestore users/{uid}
  const uidByKey = {};
  for (const s of STAFF) {
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(s.email);
      await auth.updateUser(userRecord.uid, {
        password: DEFAULT_PASSWORD,
        displayName: s.fullName,
        emailVerified: true,
      });
      console.log(`↺ Updated Auth: ${s.email} (${userRecord.uid})`);
    } catch (err) {
      if (err.code !== "auth/user-not-found") throw err;
      userRecord = await auth.createUser({
        email: s.email,
        password: DEFAULT_PASSWORD,
        displayName: s.fullName,
        emailVerified: true,
      });
      console.log(`✅ Created Auth: ${s.email} (${userRecord.uid})`);
    }

    uidByKey[s.key] = userRecord.uid;
    await db.collection("users").doc(userRecord.uid).set(
      {
        id: userRecord.uid,
        fullName: s.fullName,
        shortName: s.shortName,
        email: s.email,
        phone: "",
        avatar: "",
        birth: "",
        gender: s.gender || "Nữ",
        position: s.position,
        role: s.role,
        contentEditor: Boolean(s.contentEditor),
        telegramChatId: "",
        createAt: now,
        updateAt: now,
      },
      { merge: true },
    );
  }

  const managerUid = uidByKey.manager_linh;
  const adminUid = uidByKey.admin;

  // 2. Create children (idempotent by deterministic slug ID so re-runs don't duplicate)
  const slugId = (s) =>
    "demo_" +
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");

  let childBatch = db.batch();
  let childCount = 0;
  for (const [teacherKey, names] of Object.entries(CHILDREN_BY_TEACHER)) {
    const teacherUid = uidByKey[teacherKey];
    for (const fullName of names) {
      const id = slugId(fullName);
      childBatch.set(
        db.collection("children").doc(id),
        {
          id,
          fullName,
          shortName: shortNameOfChild(fullName),
          avatar: "",
          birth: "",
          gender: "",
          status: "studying",
          teacherIds: [teacherUid],
          managerIds: [managerUid],
          parentIds: [],
          parentName: "",
          parentPhone: "",
          address: "",
          note: "",
          updateById: adminUid,
          createAt: now,
          updateAt: now,
        },
        { merge: true },
      );
      childCount++;
    }
  }
  await childBatch.commit();
  console.log(`✅ Seeded ${childCount} children.`);

  // 3. Import fields, skills, targets, interventions
  for (const col of ["fields", "skills", "targets", "interventions"]) {
    const entries = Object.entries(bank[col] || {});
    for (let i = 0; i < entries.length; i += 400) {
      const batch = db.batch();
      for (const [docId, rawData] of entries.slice(i, i + 400)) {
        batch.set(db.collection(col).doc(docId), convertValue(rawData), { merge: true });
      }
      await batch.commit();
    }
    console.log(`✅ Imported ${entries.length} docs into "${col}".`);
  }

  // 4. Touch all Meta/* documents
  const metaCols = [
    "users",
    "children",
    "fields",
    "skills",
    "targets",
    "interventions",
    "plans",
    "reports",
    "carts",
    "reportSaveds",
    "comments",
    "posts",
    "site",
    "media",
  ];
  const metaBatch = db.batch();
  for (const col of metaCols) {
    metaBatch.set(
      db.collection("Meta").doc(col),
      { lastUpdated: now, resetAt: now },
      { merge: true },
    );
  }
  await metaBatch.commit();
  console.log("✅ Updated all Meta/* cache timestamps.");
  console.log("\n🎉 TRUNG TAM DEMO SEEDING COMPLETE!");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
