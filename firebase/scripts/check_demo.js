/**
 * Quick verification of seeded trungtam-demo-hvedu project
 */
const path = require("path");
const admin = require(
  path.resolve(__dirname, "../../../HVEDU_30_11_2026/firebase/scripts/node_modules/firebase-admin"),
);
const sa = require(path.join(__dirname, "serviceAccountKey.json"));
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();
const auth = admin.auth();

async function main() {
  console.log("Project:", sa.project_id);
  const authUsers = await auth.listUsers(100);
  console.log(`Auth users: ${authUsers.users.length}`);
  authUsers.users.forEach((u) => console.log(`  - ${u.email} (${u.displayName}) uid=${u.uid}`));

  for (const col of ["users", "children", "fields", "skills", "targets", "interventions", "Meta"]) {
    const snap = await db.collection(col).get();
    console.log(`Firestore ${col}: ${snap.size} docs`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
