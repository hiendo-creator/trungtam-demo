/**
 * Export live target bank (fields, skills, targets) and support levels (interventions)
 * READ-ONLY from hvedu-hyvong to firebase/scripts/data/hyvong_bank_export.json
 */
const fs = require("fs");
const path = require("path");
const admin = require(path.resolve(__dirname, "../../../HVEDU_30_11_2026/firebase/scripts/node_modules/firebase-admin"));

const SA_PATH = path.resolve(__dirname, "../../../HVEDU_30_11_2026/firebase/scripts/serviceAccountKey.json");
const OUT_DIR = path.join(__dirname, "data");
const OUT_PATH = path.join(OUT_DIR, "hyvong_bank_export.json");

function serialize(val) {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(serialize);
  if (typeof val === "object") {
    if (typeof val.toMillis === "function" && typeof val.seconds === "number") {
      return { __type: "Timestamp", seconds: val.seconds, nanoseconds: val.nanoseconds || 0 };
    }
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = serialize(v);
    return out;
  }
  return val;
}

async function main() {
  const sa = require(SA_PATH);
  admin.initializeApp({ credential: admin.credential.cert(sa) });
  const db = admin.firestore();

  const cols = ["fields", "skills", "targets", "interventions"];
  const dump = {};
  for (const col of cols) {
    const snap = await db.collection(col).get();
    dump[col] = {};
    snap.forEach((doc) => {
      dump[col][doc.id] = serialize(doc.data());
    });
    console.log(`${col}: ${snap.size} docs`);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(dump, null, 2), "utf8");
  console.log("Saved to", OUT_PATH);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
