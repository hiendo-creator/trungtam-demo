/**
 * HVEDU — import the target bank v2 (Lĩnh vực -> Kỹ năng -> Mục tiêu)
 * ------------------------------------------------------------------
 * Input : data/target_bank_v2.json (made by build_target_bank_v2.py from the
 *         center's Excel; data/ is gitignored).
 * Effect: - updates the 15 fields (name, desc, order), hides the 2 old ones;
 *         - creates `skills` + new `targets` (importBatch = bank.version);
 *         - old targets still used by carts / planTasks / reportTasks /
 *           reportSaveds are HIDDEN (archived: true), unused ones are DELETED;
 *         - touches Meta/fields, Meta/skills, Meta/targets with `resetAt` so
 *           every client reloads the bank in full once.
 *
 * Usage (from firebase/scripts, serviceAccountKey.json next to this file):
 *   node import_target_bank_v2.js                 # dry run (default): report only
 *   node import_target_bank_v2.js --apply         # backup to data/, then write
 *   node import_target_bank_v2.js --apply --force # re-run over an earlier import
 *   node import_target_bank_v2.js --local-seed <in.json> [--out <out.json>]
 *        # apply the same change to a local-seed.json (REACT_APP_LOCAL_MODE)
 *   node import_target_bank_v2.js --self-test     # test the pure planner, no I/O
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "data");
const BANK_PATH = path.join(DATA_DIR, "target_bank_v2.json");
const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");
const ORDER_STEP = 1000;
const BATCH_LIMIT = 400;
const IMPORT_USER = "import-bank-v2";
const REF_COLLECTIONS = ["carts", "planTasks", "reportTasks", "reportSaveds"];

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};

const autoId = () => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.randomBytes(20);
  let id = "";
  for (let i = 0; i < 20; i++) id += chars[bytes[i] % chars.length];
  return id;
};

// ---------------------------------------------------------------------------
// Pure planner: what to write, given the bank file and the current data.
// ---------------------------------------------------------------------------
/**
 * @param bank     parsed target_bank_v2.json
 * @param current  { fields: Map<id,data>, skills: Map<id,data>, targets: Map<id,data>,
 *                   refs: { [collection]: Array<{id, targetId, childId?, planId?}> },
 *                   plans: Map<id,{status}> }
 * @param opts     { force?: boolean, newId?: () => string }
 */
function planImport(bank, current, opts = {}) {
  const newId = opts.newId || autoId;
  const batch = String(bank.version || "");
  if (!batch) throw new Error("Bank file has no version.");

  const already = [...current.skills.values(), ...current.targets.values()].some(
    (d) => d.importBatch === batch,
  );
  if (already && !opts.force) {
    throw new Error(
      `Bank "${batch}" was already imported (skills/targets with importBatch="${batch}" exist). ` +
        "Use --force to replace it.",
    );
  }

  // Fields
  const bankFieldIds = new Set(bank.fields.map((f) => f.id));
  const fieldUpdates = bank.fields.map((f) => ({
    id: f.id,
    exists: current.fields.has(f.id),
    data: { name: f.name, desc: f.desc || "", order: f.order, archived: false },
  }));
  const archiveFields = (bank.archiveFields || []).filter((id) => current.fields.has(id));
  const unknownFields = [...current.fields.keys()].filter(
    (id) => !bankFieldIds.has(id) && !archiveFields.includes(id) && current.fields.get(id).archived !== true,
  );

  // New skills + targets
  const newSkills = [];
  const newTargets = [];
  for (const f of bank.fields) {
    f.skills.forEach((s, si) => {
      const skillId = newId();
      newSkills.push({
        id: skillId,
        data: { fieldId: f.id, name: s.name, order: (si + 1) * ORDER_STEP, archived: false, importBatch: batch },
      });
      s.targets.forEach((t, ti) => {
        newTargets.push({
          id: newId(),
          data: {
            fieldId: f.id,
            skillId,
            name: t.name,
            content: t.content || "",
            order: (ti + 1) * ORDER_STEP,
            archived: false,
            importBatch: batch,
          },
        });
      });
    });
  }

  // Old targets / skills: everything that exists now.
  const referenced = new Map(); // targetId -> Set(collection)
  for (const col of REF_COLLECTIONS) {
    for (const row of current.refs[col] || []) {
      if (!row.targetId) continue;
      if (!referenced.has(row.targetId)) referenced.set(row.targetId, new Set());
      referenced.get(row.targetId).add(col);
    }
  }
  const archiveTargets = [];
  const deleteTargets = [];
  for (const [id] of current.targets) {
    (referenced.has(id) ? archiveTargets : deleteTargets).push(id);
  }
  const archiveSkills = [...current.skills.keys()].filter((id) => current.skills.get(id).archived !== true);

  // Report
  const oldIds = new Set(current.targets.keys());
  const refCounts = {};
  for (const col of REF_COLLECTIONS) {
    refCounts[col] = (current.refs[col] || []).filter((r) => oldIds.has(r.targetId)).length;
  }
  const childrenWithOldCarts = new Set(
    (current.refs.carts || []).filter((r) => oldIds.has(r.targetId)).map((r) => r.childId),
  );
  const pendingPlans = new Set(
    (current.refs.planTasks || [])
      .filter((r) => oldIds.has(r.targetId) && current.plans.get(r.planId)?.status === "pending")
      .map((r) => r.planId),
  );
  const missingRefs = new Set();
  for (const [targetId] of referenced) if (!oldIds.has(targetId)) missingRefs.add(targetId);

  return {
    batch,
    fieldUpdates,
    archiveFields,
    newSkills,
    newTargets,
    archiveTargets,
    deleteTargets,
    archiveSkills,
    report: {
      fields: fieldUpdates.length,
      fieldsMissing: fieldUpdates.filter((f) => !f.exists).map((f) => f.id),
      fieldsArchived: archiveFields.length,
      fieldsUnknown: unknownFields,
      skills: newSkills.length,
      targets: newTargets.length,
      oldTargets: current.targets.size,
      oldTargetsHidden: archiveTargets.length,
      oldTargetsDeleted: deleteTargets.length,
      oldSkillsHidden: archiveSkills.length,
      rowsUsingOldTargets: refCounts,
      cartsWithOldTargets: refCounts.carts,
      childrenWithOldCarts: childrenWithOldCarts.size,
      pendingPlansWithOldTargets: pendingPlans.size,
      referencesToMissingTargets: missingRefs.size,
    },
  };
}

function printReport(r, mode) {
  const line = (label, value) => console.log(`  ${label.padEnd(46)} ${value}`);
  console.log(`\n=== Ngân hàng mục tiêu v2 — ${mode} ===`);
  line("Lĩnh vực cập nhật (tên, mô tả, thứ tự):", r.fields);
  if (r.fieldsMissing.length) line("  ⚠ chưa có trên Firestore (sẽ tạo):", r.fieldsMissing.join(", "));
  line("Lĩnh vực cũ sẽ ẩn:", r.fieldsArchived);
  if (r.fieldsUnknown.length) line("  ⚠ lĩnh vực không có trong file (giữ nguyên):", r.fieldsUnknown.join(", "));
  line("Kỹ năng tạo mới:", r.skills);
  line("Mục tiêu tạo mới:", r.targets);
  line("Mục tiêu cũ hiện có:", r.oldTargets);
  line("  → đang được dùng, sẽ ẨN (giữ KH/BC cũ):", r.oldTargetsHidden);
  line("  → không ai dùng, sẽ XÓA:", r.oldTargetsDeleted);
  if (r.oldSkillsHidden) line("Kỹ năng cũ sẽ ẩn (chạy lại --force):", r.oldSkillsHidden);
  line("Dòng đang trỏ tới mục tiêu cũ:", JSON.stringify(r.rowsUsingOldTargets));
  line("Giỏ có mục tiêu cũ (số trẻ):", `${r.cartsWithOldTargets} (${r.childrenWithOldCarts} trẻ)`);
  line("KH đang CHỜ DUYỆT có mục tiêu cũ:", r.pendingPlansWithOldTargets);
  if (r.referencesToMissingTargets) line("  ℹ dòng trỏ tới mục tiêu đã mất từ trước:", r.referencesToMissingTargets);
  console.log("");
}

// ---------------------------------------------------------------------------
// Firestore
// ---------------------------------------------------------------------------
async function loadFirestore(db) {
  const all = async (col, fields) => {
    const q = fields ? db.collection(col).select(...fields) : db.collection(col);
    const snap = await q.get();
    return snap.docs;
  };
  const toMap = (docs) => new Map(docs.map((d) => [d.id, d.data()]));
  const [fields, skills, targets, plans, ...refDocs] = await Promise.all([
    all("fields"),
    all("skills"),
    all("targets"),
    all("plans", ["status"]),
    ...REF_COLLECTIONS.map((col) => all(col, ["targetId", "childId", "planId"])),
  ]);
  const refs = {};
  REF_COLLECTIONS.forEach((col, i) => {
    refs[col] = refDocs[i].map((d) => ({ id: d.id, ...d.data() }));
  });
  return { fields: toMap(fields), skills: toMap(skills), targets: toMap(targets), plans: toMap(plans), refs };
}

const toPlain = (val) => {
  if (val && typeof val.toMillis === "function") return { __type: "Timestamp", seconds: val.seconds, nanoseconds: val.nanoseconds };
  if (Array.isArray(val)) return val.map(toPlain);
  if (val && typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val)) out[k] = toPlain(val[k]);
    return out;
  }
  return val;
};

async function applyFirestore(admin, db, plan, current) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(DATA_DIR, `backup_${stamp}.json`);
  const dump = {};
  for (const col of ["fields", "skills", "targets"]) {
    dump[col] = {};
    for (const [id, data] of current[col]) dump[col][id] = toPlain(data);
  }
  fs.writeFileSync(backupPath, JSON.stringify(dump, null, 1), "utf8");
  console.log(`💾 Backup: ${backupPath}`);

  const ts = admin.firestore.FieldValue.serverTimestamp();
  const ops = [];
  const set = (col, id, data, merge = false) => ops.push({ kind: "set", col, id, data, merge });
  const update = (col, id, data) => ops.push({ kind: "update", col, id, data });
  const del = (col, id) => ops.push({ kind: "delete", col, id });

  for (const f of plan.fieldUpdates) {
    set("fields", f.id, { ...f.data, updateAt: ts, ...(f.exists ? {} : { createAt: ts }) }, true);
  }
  for (const id of plan.archiveFields) update("fields", id, { archived: true, updateAt: ts });
  for (const s of plan.newSkills) {
    set("skills", s.id, { ...s.data, createdById: IMPORT_USER, updateById: IMPORT_USER, createAt: ts, updateAt: ts });
  }
  for (const t of plan.newTargets) {
    set("targets", t.id, { ...t.data, createdById: IMPORT_USER, updateById: IMPORT_USER, createAt: ts, updateAt: ts });
  }
  for (const id of plan.archiveSkills) update("skills", id, { archived: true, updateById: IMPORT_USER, updateAt: ts });
  for (const id of plan.archiveTargets) update("targets", id, { archived: true, updateById: IMPORT_USER, updateAt: ts });
  for (const id of plan.deleteTargets) del("targets", id);

  let written = 0;
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + BATCH_LIMIT)) {
      const ref = db.collection(op.col).doc(op.id);
      if (op.kind === "set" && op.merge) batch.set(ref, op.data, { merge: true });
      else if (op.kind === "set") batch.set(ref, op.data);
      else if (op.kind === "update") batch.update(ref, op.data);
      else batch.delete(ref);
    }
    await batch.commit();
    written += Math.min(BATCH_LIMIT, ops.length - i);
    process.stdout.write(`\r✍  ${written}/${ops.length} thao tác`);
  }
  console.log("");

  // resetAt: clients drop their incremental cache and reload in full once
  // (hard deletes cannot be seen by the `updateAt >=` delta query).
  const now = admin.firestore.Timestamp.now();
  const meta = db.collection("Meta");
  await Promise.all([
    meta.doc("fields").set({ lastUpdated: now }, { merge: true }),
    meta.doc("skills").set({ lastUpdated: now, resetAt: now }, { merge: true }),
    meta.doc("targets").set({ lastUpdated: now, resetAt: now }, { merge: true }),
  ]);
  console.log("✅ Đã chạm Meta/fields, Meta/skills, Meta/targets (resetAt).");
}

// ---------------------------------------------------------------------------
// local-seed.json (REACT_APP_LOCAL_MODE)
// ---------------------------------------------------------------------------
function applyLocalSeed(bank, inPath, outPath, force) {
  const raw = JSON.parse(fs.readFileSync(inPath, "utf8"));
  const unwrap = (col) => {
    const m = new Map();
    for (const [id, d] of Object.entries(raw[col] || {})) m.set(id, d && d.__data ? d.__data : d);
    return m;
  };
  const refs = {};
  for (const col of REF_COLLECTIONS) {
    refs[col] = [...unwrap(col)].map(([id, d]) => ({ id, targetId: d.targetId, childId: d.childId, planId: d.planId }));
  }
  const current = { fields: unwrap("fields"), skills: unwrap("skills"), targets: unwrap("targets"), plans: unwrap("plans"), refs };
  const plan = planImport(bank, current, { force });
  printReport(plan.report, "local-seed");

  const sec = Math.floor(Date.now() / 1000);
  const ts = { __type: "Timestamp", seconds: sec, nanoseconds: 0 };
  const put = (col, id, data) => {
    if (!raw[col]) raw[col] = {};
    raw[col][id] = data;
  };
  const get = (col, id) => {
    const d = raw[col] && raw[col][id];
    return d && d.__data ? d.__data : d;
  };
  for (const f of plan.fieldUpdates) put("fields", f.id, { ...(get("fields", f.id) || { createAt: ts }), ...f.data, updateAt: ts });
  for (const id of plan.archiveFields) put("fields", id, { ...get("fields", id), archived: true, updateAt: ts });
  for (const s of plan.newSkills) put("skills", s.id, { ...s.data, createdById: IMPORT_USER, updateById: IMPORT_USER, createAt: ts, updateAt: ts });
  for (const t of plan.newTargets) put("targets", t.id, { ...t.data, createdById: IMPORT_USER, updateById: IMPORT_USER, createAt: ts, updateAt: ts });
  for (const id of plan.archiveSkills) put("skills", id, { ...get("skills", id), archived: true, updateAt: ts });
  for (const id of plan.archiveTargets) put("targets", id, { ...get("targets", id), archived: true, updateAt: ts });
  for (const id of plan.deleteTargets) delete raw.targets[id];
  if (!raw.Meta) raw.Meta = {};
  for (const name of ["fields", "skills", "targets"]) {
    put("Meta", name, { ...(get("Meta", name) || {}), lastUpdated: ts, ...(name === "fields" ? {} : { resetAt: ts }) });
  }
  fs.writeFileSync(outPath, JSON.stringify(raw), "utf8");
  console.log(`✅ Đã ghi ${outPath}. Trong app local: xóa dữ liệu local (resetLocalSeedData) để nạp lại.`);
}

// ---------------------------------------------------------------------------
// Self-test of the pure planner
// ---------------------------------------------------------------------------
function selfTest() {
  const assert = require("assert");
  let n = 0;
  const newId = () => `id${++n}`;
  const bank = {
    version: "T1",
    archiveFields: ["oldF"],
    fields: [
      { id: "f1", order: 1, name: "A", desc: "", skills: [
        { name: "S1", targets: [{ name: "t1", content: "c1" }, { name: "t2", content: "" }] },
        { name: "S2", targets: [{ name: "t3", content: "" }] },
      ] },
    ],
  };
  const current = {
    fields: new Map([["f1", { name: "a" }], ["oldF", { name: "old" }], ["x", { name: "x" }]]),
    skills: new Map(),
    targets: new Map([["o1", { name: "old1" }], ["o2", { name: "old2" }], ["o3", { name: "old3" }]]),
    plans: new Map([["p1", { status: "pending" }], ["p2", { status: "approved" }]]),
    refs: {
      carts: [{ id: "c", targetId: "o1", childId: "k1" }],
      planTasks: [{ id: "a", targetId: "o2", planId: "p1" }, { id: "b", targetId: "o2", planId: "p2" }, { id: "z", targetId: "gone", planId: "p2" }],
      reportTasks: [],
      reportSaveds: [],
    },
  };
  const plan = planImport(bank, current, { newId });
  assert.deepStrictEqual(plan.newSkills.map((s) => [s.data.name, s.data.order, s.data.fieldId]), [["S1", 1000, "f1"], ["S2", 2000, "f1"]]);
  assert.deepStrictEqual(plan.newTargets.map((t) => [t.data.name, t.data.order, t.data.skillId]), [["t1", 1000, "id1"], ["t2", 2000, "id1"], ["t3", 1000, "id4"]]);
  assert.deepStrictEqual(plan.archiveTargets.sort(), ["o1", "o2"]);
  assert.deepStrictEqual(plan.deleteTargets, ["o3"]);
  assert.deepStrictEqual(plan.archiveFields, ["oldF"]);
  assert.deepStrictEqual(plan.report.fieldsUnknown, ["x"]);
  assert.strictEqual(plan.report.pendingPlansWithOldTargets, 1);
  assert.strictEqual(plan.report.childrenWithOldCarts, 1);
  assert.strictEqual(plan.report.referencesToMissingTargets, 1);

  // Re-run protection
  const after = { ...current, skills: new Map([["id1", { importBatch: "T1" }]]) };
  assert.throws(() => planImport(bank, after, { newId }), /already imported/);
  const forced = planImport(bank, after, { newId, force: true });
  assert.deepStrictEqual(forced.archiveSkills, ["id1"]);
  console.log("✅ self-test OK");
}

// ---------------------------------------------------------------------------
async function main() {
  if (has("--self-test")) return selfTest();

  if (!fs.existsSync(BANK_PATH)) {
    console.error(`❌ Không thấy ${BANK_PATH}. Chạy trước: python -I build_target_bank_v2.py "<file Excel>" data/target_bank_v2.json`);
    process.exit(1);
  }
  const bank = JSON.parse(fs.readFileSync(BANK_PATH, "utf8"));
  const force = has("--force");

  const seedIn = argValue("--local-seed");
  if (seedIn) {
    const out = argValue("--out") || seedIn.replace(/\.json$/i, ".bankv2.json");
    return applyLocalSeed(bank, seedIn, out, force);
  }

  if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
    console.error(`❌ Không thấy ${SERVICE_ACCOUNT_PATH} (Firebase Console → Project settings → Service accounts).`);
    process.exit(1);
  }
  const admin = require("firebase-admin");
  admin.initializeApp({ credential: admin.credential.cert(require(SERVICE_ACCOUNT_PATH)) });
  const db = admin.firestore();

  console.log("📥 Đang đọc dữ liệu hiện tại…");
  const current = await loadFirestore(db);
  const plan = planImport(bank, current, { force });
  const apply = has("--apply");
  printReport(plan.report, apply ? "APPLY" : "DRY RUN (chưa ghi gì)");
  if (!apply) {
    console.log("👉 Kiểm tra số liệu ở trên, rồi chạy lại với --apply để ghi.");
    return;
  }
  await applyFirestore(admin, db, plan, current);
  console.log("🎉 Xong. Mở web → Ngân hàng mục tiêu để kiểm tra (15 lĩnh vực, đúng thứ tự).");
}

if (require.main === module) {
  main().then(
    () => process.exit(0),
    (err) => {
      console.error("❌", err.message || err);
      process.exit(1);
    },
  );
}

module.exports = { planImport };
