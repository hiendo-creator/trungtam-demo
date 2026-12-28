import localforage from "localforage";
import { PARENT_USERNAME_RE, toParentEmail } from "../parent/parentAccount";

const localBackendStore = localforage.createInstance({
  name: "HVEdu_LocalBackend",
  storeName: "collections",
});

const LOCAL_DB_STORAGE_KEY = "__HVEDU_LOCAL_DB_V1__";
const LOCAL_DB_REV_KEY = "__HVEDU_LOCAL_DB_REV__";
const LOCAL_AUTH_UID_KEY = "__HVEDU_LOCAL_AUTH_UID__";
const LOCAL_PASSWORDS_KEY = "__HVEDU_LOCAL_PASSWORDS__";

export class LocalTimestamp {
  seconds: number;
  nanoseconds: number;

  constructor(seconds: number, nanoseconds = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  static now() {
    const ms = Date.now();
    return new LocalTimestamp(Math.floor(ms / 1000), (ms % 1000) * 1_000_000);
  }

  toMillis() {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1_000_000);
  }

  toDate() {
    return new Date(this.toMillis());
  }

  toJSON() {
    return {
      __type: "Timestamp",
      seconds: this.seconds,
      nanoseconds: this.nanoseconds,
    };
  }
}

export const SERVER_TIMESTAMP_SENTINEL = { __localServerTimestamp: true };

function hydrate(val: any): any {
  if (val === null || val === undefined) return val;
  if (val instanceof LocalTimestamp) return val;
  if (Array.isArray(val)) return val.map(hydrate);
  if (typeof val === "object") {
    if (val.__localServerTimestamp) {
      return LocalTimestamp.now();
    }
    if (val.__type === "Timestamp" && typeof val.seconds === "number") {
      return new LocalTimestamp(val.seconds, val.nanoseconds || 0);
    }
    if (
      typeof val.seconds === "number" &&
      typeof val.nanoseconds === "number" &&
      Object.keys(val).length <= 3 &&
      !("id" in val)
    ) {
      return new LocalTimestamp(val.seconds, val.nanoseconds);
    }
    const out: Record<string, any> = {};
    for (const k of Object.keys(val)) {
      out[k] = hydrate(val[k]);
    }
    return out;
  }
  return val;
}

function dehydrate(val: any): any {
  if (val === null || val === undefined) return val;
  if (val instanceof LocalTimestamp) return val.toJSON();
  if (val instanceof Date) {
    return LocalTimestamp.now().toJSON();
  }
  if (Array.isArray(val)) return val.map(dehydrate);
  if (typeof val === "object") {
    if (val.__localServerTimestamp) {
      return LocalTimestamp.now().toJSON();
    }
    const out: Record<string, any> = {};
    for (const k of Object.keys(val)) {
      out[k] = dehydrate(val[k]);
    }
    return out;
  }
  return val;
}

function genId(prefix = ""): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let s = prefix;
  for (let i = 0; i < 20; i++) {
    s += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return s;
}

type CollectionMap = Record<string, Record<string, Record<string, any>>>;

let memoryDb: CollectionMap | null = null;
let loadPromise: Promise<CollectionMap> | null = null;
let loadedRev = "";

function readDbRev(): string {
  try {
    return localStorage.getItem(LOCAL_DB_REV_KEY) || "";
  } catch {
    return "";
  }
}

async function ensureDbLoaded(): Promise<CollectionMap> {
  const curRev = readDbRev();
  if (memoryDb && (!curRev || curRev === loadedRev)) return memoryDb;
  if (memoryDb && curRev !== loadedRev) {
    memoryDb = null;
    loadPromise = null;
  }
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const revAtLoad = readDbRev();
    const saved = await localBackendStore.getItem<CollectionMap>(LOCAL_DB_STORAGE_KEY);
    if (saved && typeof saved === "object" && saved.users) {
      memoryDb = hydrate(saved);
      loadedRev = revAtLoad;
      if (memoryDb && memoryDb.fields && !memoryDb.fields["suyDoanTamTriField01"]) {
        const nowTs = LocalTimestamp.now();
        memoryDb.fields["suyDoanTamTriField01"] = {
          id: "suyDoanTamTriField01",
          name: "Suy đoán tâm trí",
          desc: "Giúp trẻ nhận biết, hiểu và dự đoán cảm xúc, suy nghĩ, mong muốn và góc nhìn của người khác trong giao tiếp xã hội.",
          createAt: nowTs,
          updateAt: nowTs,
        };
        if (!memoryDb.Meta) memoryDb.Meta = {};
        memoryDb.Meta["fields"] = {
          ...(memoryDb.Meta["fields"] || { id: "fields" }),
          id: "fields",
          lastUpdated: nowTs,
        };
        await persistDb();
      }
      return memoryDb!;
    }

    const res = await fetch("/local-seed.json");
    const raw = await res.json();
    const dbMap: CollectionMap = {
      Meta: {},
      carts: {},
      children: {},
      comments: {},
      fields: {},
      interventions: {},
      planTasks: {},
      plans: {},
      reportSaveds: {},
      reportTasks: {},
      reports: {},
      skills: {},
      posts: {},
      postContents: {},
      site: {},
      media: {},
      suggests: {},
      targets: {},
      users: {},
    };

    for (const colName of Object.keys(raw)) {
      dbMap[colName] = {};
      const colObj = raw[colName] || {};
      for (const docId of Object.keys(colObj)) {
        const docData = colObj[docId]?.__data ?? colObj[docId];
        dbMap[colName][docId] = hydrate(docData);
      }
    }

    memoryDb = dbMap;
    await persistDb();
    return memoryDb;
  })();

  return loadPromise;
}

async function persistDb() {
  if (!memoryDb) return;
  await localBackendStore.setItem(LOCAL_DB_STORAGE_KEY, dehydrate(memoryDb));
  try {
    const rev = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(LOCAL_DB_REV_KEY, rev);
    loadedRev = rev;
  } catch {
    /* ignore */
  }
}

export async function resetLocalSeedData() {
  await localBackendStore.clear();
  localStorage.removeItem(LOCAL_AUTH_UID_KEY);
  localStorage.removeItem(LOCAL_PASSWORDS_KEY);
  memoryDb = null;
  loadPromise = null;
  await ensureDbLoaded();
}

export async function getLocalSeedUsers(): Promise<any[]> {
  const db = await ensureDbLoaded();
  return Object.entries(db.users || {}).map(([id, data]) => ({
    id,
    ...data,
  }));
}

function getComparableValue(v: any): any {
  if (v instanceof LocalTimestamp) return v.toMillis();
  if (v && typeof v === "object" && typeof v.seconds === "number") {
    return v.seconds * 1000 + (v.nanoseconds || 0) / 1_000_000;
  }
  if (v instanceof Date) return v.getTime();
  return v;
}

export type LocalConstraint =
  | { type: "where"; field: string; op: string; value: any }
  | { type: "orderBy"; field: string; dir: "asc" | "desc" }
  | { type: "limit"; n: number };

export async function localGetDoc(colName: string, docId: string) {
  const db = await ensureDbLoaded();
  const col = db[colName] || {};
  const data = col[docId];
  return {
    id: docId,
    exists: () => data !== undefined,
    data: () => (data ? { ...data } : undefined),
  };
}

export async function localGetDocs(
  colName: string,
  constraints: LocalConstraint[] = [],
) {
  const db = await ensureDbLoaded();
  const col = db[colName] || {};
  let rows = Object.entries(col).map(([id, data]) => ({
    id,
    data: { ...data },
  }));

  for (const c of constraints) {
    if (!c) continue;
    if (c.type === "where") {
      rows = rows.filter(({ id, data }) => {
        const fieldVal = c.field === "id" ? (data.id ?? id) : data[c.field];
        const target = c.value;
        switch (c.op) {
          case "==":
            return fieldVal === target;
          case "!=":
            return fieldVal !== target;
          case "array-contains":
            return Array.isArray(fieldVal) && fieldVal.includes(target);
          case "in":
            return Array.isArray(target) && target.includes(fieldVal);
          case ">=":
            return getComparableValue(fieldVal) >= getComparableValue(target);
          case "<=":
            return getComparableValue(fieldVal) <= getComparableValue(target);
          case ">":
            return getComparableValue(fieldVal) > getComparableValue(target);
          case "<":
            return getComparableValue(fieldVal) < getComparableValue(target);
          default:
            return true;
        }
      });
    }
  }

  const orderConstraints = constraints.filter(
    (c): c is Extract<LocalConstraint, { type: "orderBy" }> =>
      Boolean(c) && c.type === "orderBy",
  );

  if (orderConstraints.length > 0) {
    rows.sort((a, b) => {
      for (const oc of orderConstraints) {
        const va = getComparableValue(a.data[oc.field]) ?? 0;
        const vb = getComparableValue(b.data[oc.field]) ?? 0;
        if (va !== vb) {
          return oc.dir === "desc" ? (va < vb ? 1 : -1) : va > vb ? 1 : -1;
        }
      }
      return 0;
    });
  }

  const limitC = constraints.find(
    (c): c is Extract<LocalConstraint, { type: "limit" }> => Boolean(c) && c.type === "limit",
  );
  if (limitC) rows = rows.slice(0, Math.max(0, limitC.n));

  return {
    empty: rows.length === 0,
    size: rows.length,
    docs: rows.map((r) => ({
      id: r.id,
      exists: () => true,
      data: () => ({ ...r.data }),
    })),
  };
}

export async function localSetDoc(
  colName: string,
  docId: string,
  value: Record<string, any>,
  options?: { merge?: boolean },
) {
  const db = await ensureDbLoaded();
  if (!db[colName]) db[colName] = {};
  const hydratedVal = hydrate(value);
  if (options?.merge && db[colName][docId]) {
    db[colName][docId] = { ...db[colName][docId], ...hydratedVal };
  } else {
    db[colName][docId] = { ...hydratedVal };
  }
  await persistDb();
}

export async function localUpdateDoc(
  colName: string,
  docId: string,
  value: Record<string, any>,
) {
  const db = await ensureDbLoaded();
  if (!db[colName]) db[colName] = {};
  const hydratedVal = hydrate(value);
  db[colName][docId] = { ...(db[colName][docId] || {}), ...hydratedVal };
  await persistDb();
}

export async function localAddDoc(
  colName: string,
  value: Record<string, any>,
) {
  const id = genId();
  await localSetDoc(colName, id, value);
  return { id };
}

export async function localDeleteDoc(colName: string, docId: string) {
  const db = await ensureDbLoaded();
  if (db[colName]) {
    delete db[colName][docId];
    await persistDb();
  }
}

export function localNewDocId() {
  return genId();
}

async function touchMeta(metaName: string) {
  await localSetDoc(
    "Meta",
    metaName,
    { lastUpdated: LocalTimestamp.now() },
    { merge: true },
  );
}

// ==================== LOCAL AUTH ====================

export type LocalAuthUser = {
  uid: string;
  email: string;
  displayName: string;
};

type AuthListener = (user: LocalAuthUser | null) => void;
const authListeners = new Set<AuthListener>();
let currentLocalUser: LocalAuthUser | null = null;
let authRestore: Promise<void> | null = null;

function getLocalPasswords(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_PASSWORDS_KEY) || "{}");
  } catch {
    return {};
  }
}

function setLocalPassword(email: string, password: string) {
  const map = getLocalPasswords();
  map[email.trim().toLowerCase()] = password;
  localStorage.setItem(LOCAL_PASSWORDS_KEY, JSON.stringify(map));
}

function notifyAuthListeners() {
  authListeners.forEach((cb) => {
    try {
      cb(currentLocalUser);
    } catch (e) {
      console.error("Local auth listener error:", e);
    }
  });
}

/** Signed-in identity for a uid: a staff user or a parent account. */
async function localAuthUserFor(uid: string): Promise<LocalAuthUser | null> {
  const staff = await localGetDoc("users", uid);
  if (staff.exists()) {
    const u = staff.data()!;
    return { uid, email: u.email || "", displayName: u.fullName || "" };
  }
  const parent = await localGetDoc("parentAccounts", uid);
  if (parent.exists()) {
    const a = parent.data()!;
    return { uid, email: a.email || "", displayName: a.displayName || "" };
  }
  return null;
}

export function getCurrentLocalAuthUser() {
  return currentLocalUser;
}

export function subscribeLocalAuth(cb: AuthListener) {
  authListeners.add(cb);

  // Every subscriber waits for the same restore. (React StrictMode subscribes
  // twice in dev; the second one used to get "signed out" before the first
  // restore finished.)
  if (!authRestore) {
    authRestore = (async () => {
      const savedUid = localStorage.getItem(LOCAL_AUTH_UID_KEY);
      if (!savedUid) return;
      const restored = await localAuthUserFor(savedUid);
      if (restored) {
        currentLocalUser = restored;
      } else {
        localStorage.removeItem(LOCAL_AUTH_UID_KEY);
        currentLocalUser = null;
      }
    })();
  }
  authRestore.then(() => {
    if (authListeners.has(cb)) cb(currentLocalUser);
  });

  return () => {
    authListeners.delete(cb);
  };
}

export async function localSignIn(email: string, password: string) {
  const db = await ensureDbLoaded();
  const targetEmail = email.trim().toLowerCase();
  if (!targetEmail || !password) {
    throw Object.assign(new Error("Invalid credentials"), {
      code: "auth/invalid-credential",
    });
  }

  const found =
    Object.entries(db.users || {}).find(
      ([, u]) => String(u.email || "").trim().toLowerCase() === targetEmail,
    ) ||
    // Parent accounts (username sign-in, stored with a local-only email).
    Object.entries(db.parentAccounts || {})
      .filter(([, a]) => String(a.email || "").toLowerCase() === targetEmail)
      .map(([id, a]) => [id, { email: a.email, fullName: a.displayName }] as [string, Record<string, any>])[0];

  if (!found) {
    throw Object.assign(new Error("User not found"), {
      code: "auth/user-not-found",
    });
  }

  const passwords = getLocalPasswords();
  if (passwords[targetEmail] && passwords[targetEmail] !== password) {
    throw Object.assign(new Error("Wrong password"), {
      code: "auth/wrong-password",
    });
  }

  const [uid, u] = found;
  currentLocalUser = {
    uid,
    email: u.email,
    displayName: u.fullName || u.email,
  };
  localStorage.setItem(LOCAL_AUTH_UID_KEY, uid);
  notifyAuthListeners();

  return { user: currentLocalUser };
}

export async function localSignOut() {
  currentLocalUser = null;
  localStorage.removeItem(LOCAL_AUTH_UID_KEY);
  notifyAuthListeners();
}

// Keep local auth state in sync across open browser tabs.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== LOCAL_AUTH_UID_KEY) return;
    if (!e.newValue) {
      currentLocalUser = null;
      notifyAuthListeners();
    } else {
      localAuthUserFor(e.newValue).then((restored) => {
        if (!restored) return;
        currentLocalUser = restored;
        notifyAuthListeners();
      });
    }
  });
}

export async function localUpdatePassword(newPassword: string) {
  if (!currentLocalUser) throw new Error("Not signed in");
  setLocalPassword(currentLocalUser.email, newPassword);
}

// ==================== LOCAL RTDB ====================

const rtdbTree: Record<string, any> = {
  status: {},
  viewingChildren: {},
};
const rtdbListeners = new Map<string, Set<(val: any) => void>>();

function getByPath(obj: any, path: string) {
  if (!path) return obj;
  if (path === ".info/connected") return true;
  const parts = path.split("/").filter(Boolean);
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return null;
    cur = cur[p];
  }
  return cur ?? null;
}

function setByPath(obj: any, path: string, val: any) {
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return;
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") {
      cur[parts[i]] = {};
    }
    cur = cur[parts[i]];
  }
  if (val === undefined) {
    delete cur[parts[parts.length - 1]];
  } else {
    cur[parts[parts.length - 1]] = val;
  }
}

function notifyRtdb(changedPath: string) {
  rtdbListeners.forEach((listeners, listenPath) => {
    if (
      changedPath === listenPath ||
      changedPath.startsWith(listenPath + "/") ||
      listenPath.startsWith(changedPath + "/")
    ) {
      const val = getByPath(rtdbTree, listenPath);
      listeners.forEach((fn) => fn(val));
    }
  });
}

export function localRtdbOnValue(path: string, cb: (val: any) => void) {
  if (!rtdbListeners.has(path)) rtdbListeners.set(path, new Set());
  rtdbListeners.get(path)!.add(cb);
  cb(getByPath(rtdbTree, path));
  return () => {
    rtdbListeners.get(path)?.delete(cb);
  };
}

export async function localRtdbSet(path: string, val: any) {
  setByPath(rtdbTree, path, val);
  notifyRtdb(path);
}

export async function localRtdbRemove(path: string) {
  setByPath(rtdbTree, path, undefined);
  notifyRtdb(path);
}

// ==================== LOCAL CLOUD FUNCTIONS ====================

function fnError(code: string, message: string) {
  return Object.assign(new Error(message), { code: `functions/${code}` });
}

/** Mirror of fn.js normResultLevel(): result level 1..5 or null. */
function normResultLevel(v: any): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}
const resultLevelField = (v: any) => (normResultLevel(v) ? { resultLevel: normResultLevel(v) as number } : {});

/** Mirror of fn.js pickSnapshot(): snapshot fields a plan row has. */
function pickSnapshot(row: any) {
  const out: Record<string, string> = {};
  for (const key of ["targetName", "skillId", "skillName", "fieldId"]) {
    if (row && typeof row[key] === "string" && row[key]) out[key] = row[key];
  }
  return out;
}

/** Mirror of fn.js buildTargetSnapshots() (target bank v2). */
function buildTargetSnapshots(db: CollectionMap, targetIds: string[], grandfathered = new Map<string, any>()) {
  const snapshots = new Map<string, Record<string, string>>();
  const rejected: string[] = [];
  for (const targetId of Array.from(new Set(targetIds.filter(Boolean)))) {
    const target = db.targets?.[targetId];
    const skill = target?.skillId ? db.skills?.[target.skillId] : undefined;
    const hidden = !target || target.archived === true || (target.skillId && (!skill || skill.archived === true));
    const old = grandfathered.get(targetId);
    if (hidden && !old) {
      rejected.push(target?.name || targetId);
      continue;
    }
    snapshots.set(targetId, {
      targetName: old?.targetName || target?.name || "",
      skillId: old?.skillId || target?.skillId || "",
      skillName: old?.skillName || skill?.name || "",
      fieldId: old?.fieldId || target?.fieldId || "",
    });
  }
  if (rejected.length) {
    throw fnError(
      "failed-precondition",
      `Có ${rejected.length} mục tiêu đã bị ẩn khỏi ngân hàng, không thể thêm vào kế hoạch: ` +
        rejected.slice(0, 3).map((n) => `"${String(n).slice(0, 60)}"`).join(", ") +
        (rejected.length > 3 ? "…" : "") +
        ". Vui lòng xóa chúng khỏi giỏ.",
    );
  }
  return snapshots;
}

// ---------------------------------------------------------------------------
// Public website (homepage + blog). Mirror of client/api/fn.js.
// Content editors = admin, or any staff with users.contentEditor == true.
// ---------------------------------------------------------------------------

function canEditContentLocal(user: any) {
  return Boolean(user && (user.role === "admin" || user.contentEditor === true));
}

function requireContentEditorLocal(user: any) {
  if (!canEditContentLocal(user)) {
    throw fnError("permission-denied", "Bạn chưa được cấp quyền Biên tập nội dung.");
  }
}

function siteStrLocal(v: any, max: number): string {
  return String(v == null ? "" : v).trim().slice(0, max);
}

function siteSlugifyLocal(text: any) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function siteHtmlTextLocal(html: any) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

// Local mode stores uploaded media as base64 data URLs (no Cloudinary),
// so allow larger HTML payloads and data:image URLs locally.
const SITE_POST_HTML_MAX_LOCAL = 12 * 1024 * 1024;

/** Validate and shape a post save request. Throws a Vietnamese message on bad input. */
function buildSitePostLocal(p: any) {
  const title = siteStrLocal(p.title, 200);
  if (!title) throw fnError("invalid-argument", "Bài viết cần có tiêu đề.");
  const html = String(p.contentHtml || "");
  if (html.length > SITE_POST_HTML_MAX_LOCAL) {
    throw fnError("invalid-argument", "Nội dung bài quá dài. Hãy tách thành nhiều bài.");
  }
  const text = siteHtmlTextLocal(html);
  const tags = Array.from(
    new Set((Array.isArray(p.tags) ? p.tags : []).map((t: any) => siteStrLocal(String(t).replace(/\s+/g, " "), 40)).filter(Boolean)),
  ).slice(0, 12);
  const excerpt = siteStrLocal(p.excerpt, 400) || (text.length > 200 ? `${text.slice(0, 197)}…` : text);
  return {
    title,
    html,
    baseSlug: siteSlugifyLocal(p.slug || title),
    fields: {
      title,
      excerpt,
      coverUrl: siteStrLocal(p.coverUrl, 2000),
      tags,
      status: p.status === "published" ? "published" : "draft",
      featured: p.featured === true,
      seoTitle: siteStrLocal(p.seoTitle, 120),
      seoDescription: siteStrLocal(p.seoDescription, 300),
      readMinutes: Math.max(1, Math.round(text.split(" ").filter(Boolean).length / 220)),
    },
  };
}

/** Keep exactly the homepage shape, with length caps, whatever the client sent. */
function cleanSiteHomeLocal(c: any) {
  c = c && typeof c === "object" ? c : {};
  const obj = (v: any): any => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const list = (v: any, max: number, map: (x: any) => any) => (Array.isArray(v) ? v.slice(0, max).map((x: any) => map(obj(x))) : []);
  const hero = obj(c.hero);
  const about = obj(c.about);
  const parentGallery = obj(c.parentGallery);
  const contact = obj(c.contact);
  return {
    hero: {
      eyebrow: siteStrLocal(hero.eyebrow, 160),
      title: siteStrLocal(hero.title, 160),
      highlight: siteStrLocal(hero.highlight, 80),
      subtitle: siteStrLocal(hero.subtitle, 500),
      imageUrl: siteStrLocal(hero.imageUrl, 2000),
    },
    stats: list(c.stats, 6, (s: any) => ({ value: siteStrLocal(s.value, 30), label: siteStrLocal(s.label, 120) })),
    about: {
      title: siteStrLocal(about.title, 160),
      body: siteStrLocal(about.body, 1500),
      points: (Array.isArray(about.points) ? about.points : []).slice(0, 8).map((x: any) => siteStrLocal(x, 200)),
      imageUrl: siteStrLocal(about.imageUrl, 2000),
    },
    programs: list(c.programs, 12, (s: any) => ({
      title: siteStrLocal(s.title, 120),
      body: siteStrLocal(s.body, 500),
      imageUrl: siteStrLocal(s.imageUrl, 2000),
    })),
    steps: list(c.steps, 8, (s: any) => ({ title: siteStrLocal(s.title, 120), body: siteStrLocal(s.body, 400) })),
    team: list(c.team, 30, (s: any) => ({
      name: siteStrLocal(s.name, 120),
      title: siteStrLocal(s.title, 200),
      photoUrl: siteStrLocal(s.photoUrl, 2000),
      years: siteStrLocal(s.years, 60),
      credentials: (Array.isArray(s.credentials) ? s.credentials : []).slice(0, 30).map((x: any) => siteStrLocal(x, 300)),
    })),
    teacherShares: list(c.teacherShares, 12, (s: any) => ({
      quote: siteStrLocal(s.quote, 1200),
      author: siteStrLocal(s.author, 120),
      role: siteStrLocal(s.role, 160),
      photoUrl: siteStrLocal(s.photoUrl, 2000),
    })),
    parentGallery: {
      title: siteStrLocal(parentGallery.title, 180),
      intro: siteStrLocal(parentGallery.intro, 1800),
      items: list(parentGallery.items, 30, (s: any) => ({
        imageUrl: siteStrLocal(s.imageUrl, 2000),
        caption: siteStrLocal(s.caption, 200),
      })),
    },
    testimonials: list(c.testimonials, 12, (s: any) => ({
      quote: siteStrLocal(s.quote, 800),
      author: siteStrLocal(s.author, 120),
      relation: siteStrLocal(s.relation, 120),
      imageUrl: siteStrLocal(s.imageUrl, 2000),
    })),
    videos: list(c.videos, 12, (s: any) => ({ url: siteStrLocal(s.url, 300), title: siteStrLocal(s.title, 160) })),
    contact: {
      address: siteStrLocal(contact.address, 300),
      phone: siteStrLocal(contact.phone, 40),
      zalo: siteStrLocal(contact.zalo, 200),
      email: siteStrLocal(contact.email, 150),
      facebook: siteStrLocal(contact.facebook, 300),
      youtube: siteStrLocal(contact.youtube, 300),
      tiktok: siteStrLocal(contact.tiktok, 300),
      hours: siteStrLocal(contact.hours, 200),
      mapEmbedUrl: siteStrLocal(contact.mapEmbedUrl, 2000),
    },
  };
}

// ==================== PARENT PORTAL (mirror of fn.js) ====================
// Parent accounts: parentAccounts/{uid} (+ a local-only `email` to sign in).
// Parents reach only invokeLocalParentFunction().

const msOf = (t: any): number => {
  if (!t) return 0;
  if (typeof t === "number") return t;
  if (typeof t.toMillis === "function") return t.toMillis();
  if (typeof t.seconds === "number") return t.seconds * 1000;
  return 0;
};
const cleanTextL = (v: any, max: number) => String(v == null ? "" : v).trim().slice(0, max);
const cleanLinkL = (v: any) => {
  const s = cleanTextL(v, 500);
  return /^https?:\/\/\S+$/i.test(s) ? s : "";
};
const cleanDayL = (v: any) => {
  const s = cleanTextL(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
};
const canSeeChildL = (user: any, child: any) =>
  Boolean(
    user &&
      child &&
      (user.role === "admin" ||
        (child.teacherIds || []).includes(user.id) ||
        (child.managerIds || []).includes(user.id)),
  );
const canTeachChildL = (user: any, child: any) =>
  Boolean(user && child && (user.role === "admin" || (child.teacherIds || []).includes(user.id)));

const shapeParentAccountL = (id: string, d: any) => ({
  uid: id,
  childId: d.childId,
  username: d.username || "",
  displayName: d.displayName || "",
  createAt: msOf(d.createAt),
  lastSeenAt: msOf(d.lastSeenAt),
});
const shapeMessageL = (id: string, d: any) => ({
  id,
  childId: d.childId,
  fromParent: d.fromParent === true,
  authorId: d.authorId || "",
  authorName: d.authorName || "",
  text: d.text || "",
  refType: d.refType || "",
  refId: d.refId || "",
  refLabel: d.refLabel || "",
  createAt: msOf(d.createAt),
});
const shapeHomeworkL = (id: string, d: any) => ({
  id,
  childId: d.childId,
  title: d.title || "",
  description: d.description || "",
  videoUrl: d.videoUrl || "",
  dueDate: d.dueDate || "",
  authorId: d.authorId || "",
  authorName: d.authorName || "",
  createAt: msOf(d.createAt),
  updateAt: msOf(d.updateAt),
  doneAt: msOf(d.doneAt),
  parentNote: d.parentNote || "",
});
const shapeAnnouncementL = (id: string, d: any, forStaff: boolean) => ({
  id,
  title: d.title || "",
  body: d.body || "",
  audience: d.audience === "children" ? "children" : "all",
  ...(forStaff ? { childIds: Array.isArray(d.childIds) ? d.childIds : [] } : {}),
  pinned: d.pinned === true,
  authorName: d.authorName || "",
  createAt: msOf(d.createAt),
});
const byCreateAscL = (a: any, b: any) => a.createAt - b.createAt;
const byCreateDescL = (a: any, b: any) => b.createAt - a.createAt;
const byAnnouncementL = (a: any, b: any) =>
  a.pinned === b.pinned ? b.createAt - a.createAt : a.pinned ? -1 : 1;

function childOrThrowL(db: CollectionMap, childId: any): any {
  if (!childId || typeof childId !== "string") throw fnError("invalid-argument", "Thiếu mã trẻ.");
  const child = db.children?.[childId];
  if (!child) throw fnError("not-found", "Không tìm thấy trẻ.");
  return { id: childId, ...child };
}
const parentAccountOfL = (db: CollectionMap, childId: string): [string, any] | null =>
  Object.entries(db.parentAccounts || {}).find(([, a]) => a.childId === childId) || null;
const childMessagesL = (db: CollectionMap, childId: string) =>
  Object.entries(db.parentMessages || {})
    .filter(([, d]) => d.childId === childId)
    .map(([id, d]) => shapeMessageL(id, d))
    .sort(byCreateAscL)
    .slice(-300);
const childHomeworksL = (db: CollectionMap, childId: string) =>
  Object.entries(db.homeworks || {})
    .filter(([, d]) => d.childId === childId)
    .map(([id, d]) => shapeHomeworkL(id, d))
    .sort(byCreateDescL);
const shapeChildMediaL = (id: string, d: any) => ({
  id,
  childId: d.childId || "",
  kind: d.kind || "image",
  source: d.source || "upload",
  provider: d.provider || "local",
  url: d.url || "",
  rawUrl: d.rawUrl || "",
  thumbUrl: d.thumbUrl || "",
  publicId: d.publicId || "",
  storageKey: d.storageKey || "",
  title: d.title || "",
  note: d.note || "",
  date: d.date || "",
  bytes: Number(d.bytes) || 0,
  duration: Number(d.duration) || 0,
  width: Number(d.width) || 0,
  height: Number(d.height) || 0,
  authorId: d.authorId || "",
  authorName: d.authorName || "",
  createAt: msOf(d.createAt),
  updateAt: msOf(d.updateAt),
});
const childMediaL = (db: CollectionMap, childId: string) =>
  Object.entries(db.childMedia || {})
    .filter(([, d]) => d.childId === childId)
    .map(([id, d]) => shapeChildMediaL(id, d))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createAt - a.createAt);
const childAnnouncementsL = (db: CollectionMap, childId: string) =>
  Object.entries(db.announcements || {})
    .filter(([, d]) => d.audience === "all" || (d.childIds || []).includes(childId))
    .map(([id, d]) => shapeAnnouncementL(id, d, false))
    .sort(byAnnouncementL)
    .slice(0, 50);

function checkMessageRefL(db: CollectionMap, childId: string, refType: any, refId: any, approvedOnly: boolean) {
  if (!refType || !refId) return { refType: "", refId: "", refLabel: "" };
  if (!["plan", "report"].includes(refType)) throw fnError("invalid-argument", "Liên kết không hợp lệ.");
  const d = db[refType === "plan" ? "plans" : "reports"]?.[String(refId)];
  if (!d || d.childId !== childId || (approvedOnly && d.status !== "approved")) {
    throw fnError("invalid-argument", "Kế hoạch / báo cáo không thuộc về bé.");
  }
  return {
    refType,
    refId: String(refId),
    refLabel: `${refType === "plan" ? "Kế hoạch" : "Báo cáo"} ${d.title || ""}`.trim(),
  };
}

function buildParentPortalL(db: CollectionMap, uid: string, account: any) {
  const childId = account.childId;
  const child = childOrThrowL(db, childId);
  const rowsOf = (col: string) =>
    Object.entries(db[col] || {})
      .filter(([, d]) => d.childId === childId)
      .map(([id, d]) => ({ id, ...d }));
  const plans = rowsOf("plans").filter((p: any) => p.status === "approved");
  const reports = rowsOf("reports").filter((r: any) => r.status === "approved");
  const reportIds = new Set(reports.map((r) => r.id));
  const planTasks = rowsOf("planTasks");
  const planTaskById = new Map(planTasks.map((t) => [t.id, t]));
  const reportTasks = rowsOf("reportTasks").filter((t: any) => reportIds.has(t.reportId));
  const users = db.users || {};
  const names = (row: any) => {
    const pt: any = row.planTaskId ? planTaskById.get(row.planTaskId) || {} : {};
    const targetId = row.targetId || pt.targetId || "";
    const t = targetId ? db.targets?.[targetId] : undefined;
    const s = t ? db.skills?.[t.skillId] : undefined;
    return {
      targetName: row.targetName || pt.targetName || t?.name || "",
      skillName: row.skillName || pt.skillName || s?.name || "",
      fieldId: row.fieldId || pt.fieldId || t?.fieldId || s?.fieldId || "",
    };
  };
  const levelNames: Record<number, string> = {};
  Object.values(db.interventions || {}).forEach((it: any) => {
    const lv = Number(it.level);
    if (Number.isInteger(lv) && lv >= 1 && lv <= 5 && it.name) levelNames[lv] = String(it.name);
  });
  return {
    account: shapeParentAccountL(uid, account),
    child: {
      id: child.id,
      fullName: child.fullName || "",
      shortName: child.shortName || "",
      avatar: child.avatar || "",
      birth: typeof child.birth === "string" ? child.birth : msOf(child.birth),
      gender: child.gender || "",
      status: child.status || "",
    },
    teachers: (child.teacherIds || [])
      .filter((id: string) => users[id])
      .map((id: string) => ({
        id,
        fullName: users[id].fullName || "",
        position: users[id].position || "",
        avatar: users[id].avatar || "",
      })),
    fields: Object.entries(db.fields || {}).map(([id, f]) => ({ id, name: f.name || "", order: Number(f.order) || 0 })),
    levelNames,
    plans: plans
      .map((p: any) => ({
        id: p.id,
        title: p.title || "",
        note: p.note || "",
        authorName: users[p.authorId]?.fullName || "",
        createAt: msOf(p.createAt),
        updateAt: msOf(p.updateAt),
        rows: planTasks
          .filter((t: any) => t.planId === p.id)
          .map((t: any) => ({
            id: t.id,
            ...names(t),
            intervention: t.intervention || "",
            content: t.content || "",
            note: t.note || "",
          })),
      }))
      .sort(byCreateDescL),
    reports: reports
      .map((r: any) => ({
        id: r.id,
        title: r.title || "",
        planId: r.planId || "",
        authorName: users[r.authorId]?.fullName || "",
        createAt: msOf(r.createAt),
        updateAt: msOf(r.updateAt),
        rows: reportTasks
          .filter((t: any) => t.reportId === r.id)
          .map((t: any) => {
            const pt: any = planTaskById.get(t.planTaskId) || {};
            return {
              id: t.id,
              planTaskId: t.planTaskId || "",
              ...names(t),
              planContent: pt.content || "",
              intervention: pt.intervention || "",
              summary: t.content || "",
              resultLevel: normResultLevel(t.resultLevel) || 0,
            };
          }),
      }))
      .sort(byCreateDescL),
    homeworks: childHomeworksL(db, childId),
    messages: childMessagesL(db, childId),
    announcements: childAnnouncementsL(db, childId),
    media: childMediaL(db, childId),
  };
}

async function invokeLocalParentFunction(db: CollectionMap, uid: string, account: any, name: string, payload: any) {
  const childId = account.childId;
  payload = payload || {};
  switch (name) {
    case "parentPortal": {
      const data = buildParentPortalL(db, uid, account);
      if (Date.now() - msOf(account.lastSeenAt) > 60 * 60 * 1000) {
        await localUpdateDoc("parentAccounts", uid, { lastSeenAt: LocalTimestamp.now() });
      }
      return { data: { success: true, ...data } };
    }
    case "parentSendMessage": {
      const text = cleanTextL(payload.text, 2000);
      if (!text) throw fnError("invalid-argument", "Tin nhắn đang trống.");
      const ref = checkMessageRefL(db, childId, payload.refType, payload.refId, true);
      const id = genId();
      const data = {
        childId,
        fromParent: true,
        authorId: uid,
        authorName: account.displayName || "Phụ huynh",
        text,
        ...ref,
        createAt: LocalTimestamp.now(),
      };
      await localSetDoc("parentMessages", id, data);
      return { data: { success: true, message: shapeMessageL(id, data) } };
    }
    case "parentHomeworkDone": {
      const id = String(payload.id || "");
      const hw = db.homeworks?.[id];
      if (!hw || hw.childId !== childId) throw fnError("not-found", "Không tìm thấy bài tập.");
      const update = {
        doneAt: payload.done === true ? LocalTimestamp.now() : null,
        parentNote: cleanTextL(payload.note, 1000),
      };
      await localUpdateDoc("homeworks", id, update);
      return { data: { success: true, homework: shapeHomeworkL(id, { ...hw, ...update }) } };
    }
    default:
      throw fnError("permission-denied", "Tài khoản phụ huynh không dùng được chức năng này.");
  }
}

export async function invokeLocalFunction(name: string, payload: any = {}) {
  const db = await ensureDbLoaded();
  const uid = currentLocalUser?.uid;

  if (!uid) {
    throw fnError("unauthenticated", "Bạn chưa đăng nhập.");
  }

  const currentUser = db.users?.[uid];
  const isAdmin = currentUser?.role === "admin";

  // Parent accounts only reach the parent actions.
  if (!currentUser && db.parentAccounts?.[uid]) {
    return invokeLocalParentFunction(db, uid, db.parentAccounts[uid], name, payload);
  }

  switch (name) {
    case "createStaffAccount": {
      if (!isAdmin) {
        throw fnError("permission-denied", "Bạn không có quyền tạo tài khoản");
      }
      const {
        email,
        password,
        fullName,
        phone = "",
        role = "teacher",
        position = "Chuyên viên Tâm lý",
      } = payload;

      if (!email || !password || !fullName) {
        throw fnError("invalid-argument", "Thiếu email, mật khẩu hoặc họ tên");
      }
      if (!["admin", "teacher"].includes(role)) {
        throw fnError("invalid-argument", "Hệ thống hiện chỉ hỗ trợ tài khoản Admin hoặc Giáo viên.");
      }

      const normEmail = String(email).trim().toLowerCase();
      const exists = Object.values(db.users || {}).some(
        (u) => String(u.email || "").trim().toLowerCase() === normEmail,
      );
      if (exists) {
        throw fnError("already-exists", "Email này đã được sử dụng");
      }

      const newUid = genId("local_");
      await localSetDoc("users", newUid, {
        id: newUid,
        avatar: "",
        birth: "",
        createAt: LocalTimestamp.now(),
        updateAt: LocalTimestamp.now(),
        email: String(email).trim(),
        fullName: String(fullName).trim(),
        phone: String(phone).trim(),
        position,
        role,
        shortName: String(fullName).trim().split(" ").slice(-1)[0] || "",
        telegramChatId: "",
      });
      setLocalPassword(normEmail, String(password));
      await touchMeta("users");

      return {
        data: {
          success: true,
          uid: newUid,
          message: "Tạo tài khoản thành công (Local)",
        },
      };
    }

    case "createPlanFromCarts": {
      const { title, childId, carts, note } = payload;
      const cleanNote = typeof note === "string" ? note.trim().slice(0, 2000) : "";
      const child = db.children?.[childId];
      if (!child) throw fnError("not-found", "Không tìm thấy trẻ.");
      if (!isAdmin && !child.teacherIds?.includes(uid)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền tạo kế hoạch.");
      }
      const snapshots = buildTargetSnapshots(db, (carts || []).map((c: any) => c?.targetId));

      const planId = genId();
      await localSetDoc("plans", planId, {
        type: "KH",
        title,
        childId,
        teacherIds: child.teacherIds || [],
        managerIds: child.managerIds || [],
        authorId: uid,
        status: "pending",
        comment: "",
        note: cleanNote,
        updateById: uid,
        createAt: LocalTimestamp.now(),
        updateAt: LocalTimestamp.now(),
      });

      for (const cart of carts || []) {
        if (!cart.targetId) continue;
        const ptId = genId();
        await localSetDoc("planTasks", ptId, {
          content: cart.content || "",
          intervention: cart.intervention || "",
          note: typeof cart.note === "string" ? cart.note.trim().slice(0, 2000) : "",
          teacherIds: child.teacherIds || [],
          managerIds: child.managerIds || [],
          authorId: uid,
          planId,
          targetId: cart.targetId,
          ...snapshots.get(cart.targetId),
          childId,
          createAt: LocalTimestamp.now(),
          updateAt: LocalTimestamp.now(),
        });
        if (cart.id && db.carts?.[cart.id]?.childId === childId) {
          await localDeleteDoc("carts", cart.id);
        }
      }

      await touchMeta("plans");
      await touchMeta("carts");

      return {
        data: { success: true, planId, message: "Thêm mới kế hoạch thành công." },
      };
    }

    case "updatePlanFromCarts": {
      const { planId, childId, carts, title, note } = payload;
      const hasNote = typeof note === "string";
      const cleanNote = hasNote ? note.trim().slice(0, 2000) : undefined;
      const plan = db.plans?.[planId];
      if (!plan) throw fnError("not-found", "Không tìm thấy kế hoạch.");
      if (plan.status !== "pending") {
        throw fnError("failed-precondition", "Chỉ được sửa kế hoạch chờ duyệt.");
      }
      const child = db.children?.[childId];
      if (!child) throw fnError("not-found", "Không tìm thấy trẻ.");
      if (plan.childId !== childId) {
        throw fnError("invalid-argument", "Kế hoạch không thuộc về trẻ này.");
      }
      if (!isAdmin && !(plan.teacherIds || []).includes(uid) && !(child.teacherIds || []).includes(uid)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền sửa kế hoạch.");
      }
      // Rows already in this plan keep their target even if it was hidden since.
      const grandfathered = new Map<string, any>(
        Object.values(db.planTasks || {})
          .filter((pt: any) => pt.planId === planId)
          .map((pt: any) => [pt.targetId, pt]),
      );
      const snapshots = buildTargetSnapshots(
        db,
        (carts || []).map((c: any) => c?.targetId),
        grandfathered,
      );

      await localUpdateDoc("plans", planId, {
        title,
        ...(hasNote ? { note: cleanNote } : {}),
        managerIds: child.managerIds || [],
        updateById: uid,
        updateAt: LocalTimestamp.now(),
      });

      for (const [id, pt] of Object.entries(db.planTasks || {})) {
        if (pt.planId === planId) {
          delete db.planTasks[id];
        }
      }

      for (const cart of carts || []) {
        if (!cart.targetId) continue;
        const ptId = genId();
        db.planTasks[ptId] = hydrate({
          childId,
          planId,
          targetId: cart.targetId,
          ...snapshots.get(cart.targetId),
          teacherIds: child.teacherIds || [],
          managerIds: child.managerIds || [],
          authorId: uid,
          content: cart.content || "",
          intervention: cart.intervention || "",
          note: typeof cart.note === "string" ? cart.note.trim().slice(0, 2000) : "",
          createAt: LocalTimestamp.now(),
          updateAt: LocalTimestamp.now(),
        });
      }

      const sentIds = new Set((carts || []).map((c: any) => c?.id).filter(Boolean));
      for (const [id, c] of Object.entries(db.carts || {})) {
        if (sentIds.has(id) && c.childId === childId) {
          delete db.carts[id];
        }
      }

      await persistDb();
      await touchMeta("plans");
      await touchMeta("carts");

      return {
        data: { success: true, planId, message: "Chỉnh sửa kế hoạch thành công." },
      };
    }

    case "deletePlan": {
      const { planId } = payload;
      const plan = db.plans?.[planId];
      if (!plan) throw fnError("not-found", "Không tìm thấy kế hoạch");
      if (!isAdmin && !plan.teacherIds?.includes(uid) && plan.authorId !== uid) {
        throw fnError("permission-denied", "Không có quyền xoá kế hoạch");
      }
      if (!isAdmin && plan.status !== "pending") {
        throw fnError("failed-precondition", "Chỉ được xoá kế hoạch đang pending");
      }

      let planTasks = 0;
      let reports = 0;
      let reportTasks = 0;
      let reportSaveds = 0;
      let comments = 0;

      delete db.plans[planId];
      for (const [id, d] of Object.entries(db.planTasks || {})) {
        if (d.planId === planId) {
          delete db.planTasks[id];
          planTasks++;
        }
      }
      for (const [id, d] of Object.entries(db.reports || {})) {
        if (d.planId === planId) {
          delete db.reports[id];
          reports++;
        }
      }
      for (const [id, d] of Object.entries(db.reportTasks || {})) {
        if (d.planId === planId) {
          delete db.reportTasks[id];
          reportTasks++;
        }
      }
      for (const [id, d] of Object.entries(db.reportSaveds || {})) {
        if (d.planId === planId) {
          delete db.reportSaveds[id];
          reportSaveds++;
        }
      }
      for (const [id, d] of Object.entries(db.comments || {})) {
        if (d._id === planId) {
          delete db.comments[id];
          comments++;
        }
      }

      await persistDb();
      await Promise.all([
        touchMeta("plans"),
        touchMeta("reports"),
        touchMeta("reportSaveds"),
        touchMeta("comments"),
      ]);

      return {
        data: {
          success: true,
          deleted: { planTasks, reports, reportTasks, reportSaveds, comments },
        },
      };
    }

    case "generateGoalSummaryAI": {
      const goal = payload?.goal;
      if (!goal?.teacherBullets?.length) {
        throw fnError("invalid-argument", "Thiếu ý chính để tạo tổng kết.");
      }
      const bullets = goal.teacherBullets.join("; ");
      const summary =
        `Trong tháng qua, ở lĩnh vực ${goal.domain}, trẻ được can thiệp với nội dung "${goal.teachingContent}" ở mức độ "${goal.supportText}". ` +
        `Qua quá trình theo dõi trực tiếp tại lớp, ghi nhận các kết quả cụ thể: ${bullets}. ` +
        `Trẻ có sự hợp tác và tiến bộ rõ nét hơn so với thời điểm đầu tháng khi được giáo viên đồng hành đúng mức độ hỗ trợ. ` +
        `Gia đình có thể tiếp tục phối hợp luyện tập thêm các tình huống tương tự tại nhà để giúp trẻ duy trì và khái quát hóa kỹ năng tốt hơn trong thời gian tới.`;
      return { data: { success: true, ok: true, summary, fallback: true } };
    }

    case "createReportFromPlan": {
      const { childId, planId, addReports, isReportSaved } = payload;
      const child = db.children?.[childId];
      const plan = db.plans?.[planId];
      if (!child || !plan) throw fnError("not-found", "Không tìm thấy trẻ hoặc kế hoạch");
      if (!isAdmin && !(child.teacherIds || []).includes(uid)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền tạo báo cáo");
      }
      if (plan.childId !== childId) {
        throw fnError("invalid-argument", "Kế hoạch không thuộc về trẻ này.");
      }
      if (plan.status !== "approved") {
        throw fnError("failed-precondition", "Chỉ được tạo báo cáo từ kế hoạch đã duyệt");
      }
      const validRows = (addReports || []).filter((item: any) => {
        const ptId = isReportSaved ? item.planTaskId : item.id;
        return db.planTasks?.[ptId]?.planId === planId;
      });
      if (validRows.length === 0) {
        throw fnError("invalid-argument", "Không có mục tiêu hợp lệ thuộc kế hoạch này.");
      }

      const reportId = genId();
      const teacherIds = child.teacherIds || [];
      const managerIds = child.managerIds || [];
      db.reports[reportId] = hydrate({
        type: "BC",
        title: plan.title || "",
        childId,
        teacherIds,
        managerIds,
        authorId: uid,
        planId,
        status: "pending",
        comment: "",
        updateById: uid,
        createAt: LocalTimestamp.now(),
        updateAt: LocalTimestamp.now(),
      });

      let deletedSaved = 0;
      for (const item of validRows) {
        const rtId = genId();
        db.reportTasks[rtId] = hydrate({
          reportId,
          planId,
          targetId: item.targetId,
          ...pickSnapshot(db.planTasks?.[isReportSaved ? item.planTaskId : item.id]),
          ...resultLevelField(item.resultLevel),
          childId,
          planTaskId: isReportSaved ? item.planTaskId : item.id,
          content: String(item.total ?? ""),
          isEdit: false,
          teacherIds,
          managerIds,
          authorId: uid,
          createAt: LocalTimestamp.now(),
          updateAt: LocalTimestamp.now(),
        });
        if (isReportSaved && item.id && db.reportSaveds?.[item.id]?.childId === childId) {
          delete db.reportSaveds[item.id];
          deletedSaved++;
        }
      }

      await persistDb();
      await touchMeta("reports");
      if (isReportSaved) await touchMeta("reportSaveds");

      return {
        data: {
          success: true,
          reportId,
          created: { reports: 1, reportTasks: validRows.length },
          deleted: { reportSaveds: deletedSaved },
        },
      };
    }

    case "saveReportSaveds": {
      const { childId, planId, addReports, isReportSaved } = payload;
      const child = db.children?.[childId];
      const plan = db.plans?.[planId];
      if (!child || !plan) throw fnError("not-found", "Không tìm thấy trẻ hoặc kế hoạch");
      if (!isAdmin && !(child.teacherIds || []).includes(uid)) {
        throw fnError("permission-denied", "Bạn không có quyền lưu nháp cho trẻ này.");
      }
      if (plan.childId !== childId) {
        throw fnError("invalid-argument", "Kế hoạch không thuộc về trẻ này.");
      }

      const teacherIds = child.teacherIds || [];
      const newItems: any[] = [];
      let deletedCount = 0;

      for (const item of addReports || []) {
        if (isReportSaved && item.id && db.reportSaveds?.[item.id]?.childId === childId) {
          delete db.reportSaveds[item.id];
          deletedCount++;
        }
        const newId = genId();
        const { id, ...rest } = item;
        const savedData = hydrate({
          ...rest,
          childId,
          planId,
          planTaskId: item.planTaskId ?? id,
          total: item.total ?? "",
          ...resultLevelField(item.resultLevel),
          teacherIds,
          managerIds: child.managerIds || [],
          authorId: uid,
          updateById: uid,
          createAt: LocalTimestamp.now(),
          updateAt: LocalTimestamp.now(),
        });
        db.reportSaveds[newId] = savedData;
        newItems.push({ ...savedData, id: newId });
      }

      await persistDb();
      await touchMeta("reportSaveds");

      return {
        data: {
          success: true,
          saved: { reportSaveds: newItems.length },
          deleted: { reportSaveds: deletedCount },
          items: newItems,
        },
      };
    }

    case "updateReportTasks": {
      const { reportId } = payload;
      const reportTasks = Array.isArray(payload.tasks) ? payload.tasks : payload.reportTasks;
      const report = db.reports?.[reportId];
      if (!report) throw fnError("not-found", "Không tìm thấy báo cáo");
      if (!isAdmin && !(report.teacherIds || []).includes(uid)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền sửa báo cáo");
      }
      if (!isAdmin && report.status !== "pending") {
        throw fnError("failed-precondition", "Báo cáo đã duyệt, không thể chỉnh sửa");
      }

      let updatedCount = 0;
      for (const task of reportTasks || []) {
        if (task?.id && db.reportTasks?.[task.id]?.reportId === reportId) {
          db.reportTasks[task.id] = {
            ...db.reportTasks[task.id],
            content: String(task.content ?? ""),
            ...resultLevelField(task.resultLevel),
            isEdit: true,
            updateAt: LocalTimestamp.now(),
          };
          updatedCount++;
        }
      }
      db.reports[reportId].updateById = uid;
      db.reports[reportId].updateAt = LocalTimestamp.now();

      await persistDb();
      await touchMeta("reports");

      return {
        data: { success: true, updatedCount },
      };
    }

    case "deleteReport": {
      const { reportId } = payload;
      const report = db.reports?.[reportId];
      if (!report) throw fnError("not-found", "Không tìm thấy báo cáo");
      if (!isAdmin && !(report.teacherIds || []).includes(uid) && report.authorId !== uid) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền xoá báo cáo");
      }
      if (!isAdmin && report.status !== "pending") {
        throw fnError("failed-precondition", "Chỉ được xoá báo cáo đang pending");
      }

      delete db.reports[reportId];
      let rtCount = 0;
      let cmtCount = 0;
      for (const [id, d] of Object.entries(db.reportTasks || {})) {
        if (d.reportId === reportId) {
          delete db.reportTasks[id];
          rtCount++;
        }
      }
      for (const [id, d] of Object.entries(db.comments || {})) {
        if (d._id === reportId) {
          delete db.comments[id];
          cmtCount++;
        }
      }

      await persistDb();
      await touchMeta("reports");
      await touchMeta("comments");

      return {
        data: {
          success: true,
          deleted: { reports: 1, reportTasks: rtCount, comments: cmtCount },
          deletedCount: rtCount,
        },
      };
    }

    case "updateChild": {
      const {
        childId,
        fullName,
        avatar,
        status,
        shortName,
        birth,
        gender,
        teacherIds,
        managerIds,
        parentName,
        parentPhone,
        address,
        note,
      } = payload;
      const child = db.children?.[childId];
      if (!child) throw fnError("not-found", "Không tìm thấy trẻ");

      const isAssignedTeacher = (child.teacherIds || []).includes(uid);

      if (!isAdmin && !isAssignedTeacher) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền cập nhật thông tin trẻ này");
      }
      if (isAdmin && status !== undefined && !["studying", "paused"].includes(status)) {
        throw fnError("invalid-argument", "Trạng thái trẻ không hợp lệ.");
      }

      const oldSorted = Array.from(new Set<string>(child.teacherIds || [])).sort();
      const oldManagers = Array.from(new Set<string>(child.managerIds || [])).sort();

      const newSorted = isAdmin
        ? Array.from(new Set<string>(teacherIds !== undefined ? teacherIds : child.teacherIds || [])).sort()
        : oldSorted;
      const newManagers = isAdmin
        ? Array.from(
            new Set<string>(managerIds !== undefined ? managerIds : child.managerIds || []),
          ).sort()
        : oldManagers;

      const teacherChanged =
        isAdmin &&
        (oldSorted.length !== newSorted.length ||
          oldSorted.some((v, i) => v !== newSorted[i]) ||
          oldManagers.length !== newManagers.length ||
          oldManagers.some((v, i) => v !== newManagers[i]));

      db.children[childId] = {
        ...child,
        fullName,
        avatar: avatar !== undefined ? avatar : child.avatar || "",
        status: isAdmin ? (status || child.status || "studying") : (child.status || "studying"),
        shortName: shortName !== undefined ? shortName : child.shortName || "",
        birth: birth !== undefined ? birth : child.birth || "",
        gender: gender !== undefined ? gender : child.gender || "",
        parentName: parentName !== undefined ? parentName : child.parentName || "",
        parentPhone: parentPhone !== undefined ? parentPhone : child.parentPhone || "",
        address: address !== undefined ? address : child.address || "",
        note: note !== undefined ? note : child.note || "",
        teacherIds: newSorted,
        managerIds: newManagers,
        updateAt: LocalTimestamp.now(),
        updateById: uid,
      };

      let updatedCount = 1;
      if (teacherChanged) {
        const cols = [
          "carts",
          "plans",
          "planTasks",
          "reports",
          "reportTasks",
          "reportSaveds",
          "comments",
        ];
        for (const col of cols) {
          for (const d of Object.values(db[col] || {})) {
            if (d.childId === childId) {
              d.teacherIds = newSorted;
              d.managerIds = newManagers;
              d.updateAt = LocalTimestamp.now();
              updatedCount++;
            }
          }
        }
      }

      await persistDb();
      await Promise.all([
        touchMeta("children"),
        touchMeta("carts"),
        touchMeta("plans"),
        touchMeta("reports"),
        touchMeta("reportSaveds"),
        touchMeta("comments"),
      ]);

      return {
        data: { ok: true, childId, teacherChanged, updatedCount },
      };
    }

    case "deleteChildDeep": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin được xoá trẻ");
      const { childId } = payload;
      if (!db.children?.[childId]) throw fnError("not-found", "Không tìm thấy trẻ");

      const counts: Record<string, number> = {
        carts: 0,
        plans: 0,
        planTasks: 0,
        reports: 0,
        reportTasks: 0,
        reportSaveds: 0,
        comments: 0,
        parentAccounts: 0,
        parentMessages: 0,
        homeworks: 0,
      };
      Object.values(db.announcements || {}).forEach((a: any) => {
        if (Array.isArray(a.childIds)) a.childIds = a.childIds.filter((id: string) => id !== childId);
      });
      for (const col of Object.keys(counts)) {
        for (const [id, d] of Object.entries(db[col] || {})) {
          if (d.childId === childId) {
            delete db[col][id];
            counts[col]++;
          }
        }
      }
      delete db.children[childId];
      await persistDb();
      await Promise.all([
        touchMeta("children"),
        touchMeta("plans"),
        touchMeta("reports"),
        touchMeta("carts"),
        touchMeta("reportSaveds"),
        touchMeta("comments"),
      ]);

      return {
        data: {
          ok: true,
          deletedChildId: childId,
          deleted: counts,
          deletedPlansCount: counts.plans,
          deletedReportsCount: counts.reports,
        },
      };
    }

    case "deleteTeacherDeep": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin được xoá giáo viên");
      const { teacherId } = payload;
      if (!db.users?.[teacherId]) throw fnError("not-found", "Không tìm thấy giáo viên");

      let updatedCount = 0;
      for (const d of Object.values(db.children || {})) {
        let changed = false;
        if (Array.isArray(d.teacherIds) && d.teacherIds.includes(teacherId)) {
          d.teacherIds = d.teacherIds.filter((x: string) => x !== teacherId);
          changed = true;
        }
        if (Array.isArray(d.managerIds) && d.managerIds.includes(teacherId)) {
          d.managerIds = d.managerIds.filter((x: string) => x !== teacherId);
          changed = true;
        }
        if (changed) updatedCount++;
      }
      const cols = [
        "carts",
        "plans",
        "planTasks",
        "reports",
        "reportTasks",
        "reportSaveds",
        "comments",
      ];
      for (const col of cols) {
        for (const d of Object.values(db[col] || {})) {
          let changed = false;
          if (Array.isArray(d.teacherIds) && d.teacherIds.includes(teacherId)) {
            d.teacherIds = d.teacherIds.filter((x: string) => x !== teacherId);
            changed = true;
          }
          if (Array.isArray(d.managerIds) && d.managerIds.includes(teacherId)) {
            d.managerIds = d.managerIds.filter((x: string) => x !== teacherId);
            changed = true;
          }
          if (d.authorId === teacherId) {
            d.authorId = "";
            changed = true;
          }
          if (changed) updatedCount++;
        }
      }

      delete db.users[teacherId];
      await persistDb();
      await Promise.all([
        touchMeta("users"),
        touchMeta("children"),
        touchMeta("carts"),
        touchMeta("plans"),
        touchMeta("reports"),
        touchMeta("reportSaveds"),
        touchMeta("comments"),
      ]);

      return {
        data: { ok: true, deletedTeacherId: teacherId, updatedCount, synced: {} },
      };
    }

    // ------------------------------------------------------------ website
    // Mirrors client/api/fn.js (saveSitePost ... setContentEditor).
    case "saveSitePost": {
      requireContentEditorLocal(currentUser);
      const p = payload || {};
      const built = buildSitePostLocal(p);
      const prev = p.id ? db.posts?.[String(p.id)] : null;
      if (p.id && !prev) throw fnError("not-found", "Không tìm thấy bài viết (có thể đã bị xoá).");
      const id = p.id ? String(p.id) : genId();
      const base = built.baseSlug || id;
      let slug = base;
      const taken = new Set(
        Object.entries(db.posts || {})
          .filter(([pid]) => pid !== id)
          .map(([, d]: [string, any]) => d.slug),
      );
      for (let i = 2; i < 60 && taken.has(slug); i++) slug = `${base}-${i}`;
      const now = LocalTimestamp.now();
      const data: Record<string, any> = { ...built.fields, slug, updateAt: now, updateById: uid };
      if (!prev) {
        data.createAt = now;
        data.createdById = uid;
        data.authorId = uid;
        data.authorName = siteStrLocal(currentUser?.fullName, 120);
        data.publishedAt = null;
      }
      if (built.fields.status === "published" && !(prev && prev.publishedAt)) data.publishedAt = now;
      await localSetDoc("posts", id, data, { merge: true });
      await localSetDoc("postContents", id, { html: built.html, updateAt: now });
      await touchMeta("posts");
      return { data: { success: true, id, slug } };
    }

    case "deleteSitePost": {
      requireContentEditorLocal(currentUser);
      const id = siteStrLocal(payload?.id, 128);
      if (!id) throw fnError("invalid-argument", "Thiếu id bài viết.");
      await localDeleteDoc("posts", id);
      await localDeleteDoc("postContents", id);
      await touchMeta("posts");
      return { data: { success: true, id } };
    }

    case "saveSiteHome": {
      requireContentEditorLocal(currentUser);
      const content = cleanSiteHomeLocal(payload?.content);
      if (JSON.stringify(content).length > 200000) throw fnError("invalid-argument", "Nội dung trang chủ quá dài.");
      await localSetDoc("site", "home", { ...content, updateAt: LocalTimestamp.now(), updateById: uid });
      await touchMeta("site");
      return { data: { success: true } };
    }

    case "uploadSiteImage": {
      requireContentEditorLocal(currentUser);
      const { imageBase64, name, width, height } = payload || {};
      if (typeof imageBase64 !== "string" || !/^data:image\/(webp|jpeg|png);base64,/.test(imageBase64)) {
        throw fnError("invalid-argument", "Ảnh không hợp lệ (chỉ nhận WebP, JPEG, PNG đã nén).");
      }
      if (imageBase64.length > 5 * 1024 * 1024) throw fnError("invalid-argument", "Ảnh sau khi nén vẫn lớn hơn 4MB.");
      const id = genId();
      // Local mode has no Cloudinary: the data URL itself is the image.
      const item = {
        url: imageBase64,
        publicId: "",
        name: siteStrLocal(name, 160),
        width: Number(width) || 0,
        height: Number(height) || 0,
        bytes: Math.round((imageBase64.length * 3) / 4),
      };
      await localSetDoc("media", id, { ...item, createAt: LocalTimestamp.now(), createdById: uid });
      await touchMeta("media");
      return { data: { success: true, id, ...item, createAt: Date.now() } };
    }

    case "deleteSiteImage": {
      requireContentEditorLocal(currentUser);
      const id = siteStrLocal(payload?.id, 128);
      if (!id || !db.media?.[id]) throw fnError("not-found", "Không tìm thấy ảnh.");
      await localDeleteDoc("media", id);
      await touchMeta("media");
      return { data: { success: true, id } };
    }

    case "setContentEditor": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin được cấp quyền biên tập.");
      const userId = siteStrLocal(payload?.userId, 128);
      if (!db.users?.[userId]) throw fnError("not-found", "Không tìm thấy nhân viên.");
      await localUpdateDoc("users", userId, {
        contentEditor: payload?.value === true,
        updateAt: LocalTimestamp.now(),
        updateById: uid,
      });
      await touchMeta("users");
      return { data: { success: true, userId, contentEditor: payload?.value === true } };
    }

    case "uploadTeacherAvatar": {
      const { teacherId, imageBase64 } = payload;
      if (!isAdmin && teacherId !== uid) {
        throw fnError("permission-denied", "Bạn chỉ được đổi avatar của chính mình");
      }
      await localUpdateDoc("users", teacherId, {
        avatar: imageBase64,
        updateAt: LocalTimestamp.now(),
      });
      await touchMeta("users");
      return { data: { success: true, teacherId, avatar: imageBase64 } };
    }

    case "uploadChildAvatar": {
      const { childId, imageBase64 } = payload;
      const child = db.children?.[childId];
      if (!child) throw fnError("not-found", "Không tìm thấy trẻ");
      const isAssignedTeacher = (child.teacherIds || []).includes(uid);
      if (!isAdmin && !isAssignedTeacher) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền thay ảnh của trẻ này");
      }
      await localUpdateDoc("children", childId, {
        avatar: imageBase64,
        updateAt: LocalTimestamp.now(),
      });
      await touchMeta("children");
      return { data: { success: true, childId, avatar: imageBase64 } };
    }

    // ------------------------------------------------------------ parent portal (staff side)

    case "parentHubGet": {
      const child = childOrThrowL(db, payload?.childId);
      if (!canSeeChildL(currentUser && { ...currentUser, id: uid }, child)) {
        throw fnError("permission-denied", "Bạn không phụ trách bé này.");
      }
      const acc = parentAccountOfL(db, child.id);
      return {
        data: {
          success: true,
          account: acc ? shapeParentAccountL(acc[0], acc[1]) : null,
          homeworks: childHomeworksL(db, child.id),
          messages: childMessagesL(db, child.id),
          canManageAccount: isAdmin,
          canEditHomework: canTeachChildL({ ...currentUser, id: uid }, child),
        },
      };
    }

    case "parentAccountSave": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin mới quản lý tài khoản phụ huynh.");
      const p = payload || {};
      const child = childOrThrowL(db, p.childId);
      const username = cleanTextL(p.username, 30).toLowerCase();
      const password = p.password == null ? "" : String(p.password);
      const displayName = cleanTextL(p.displayName, 120) || `Phụ huynh bé ${child.fullName || ""}`.trim();
      if (username && !PARENT_USERNAME_RE.test(username)) {
        throw fnError(
          "invalid-argument",
          "Tên đăng nhập 3–30 ký tự, bắt đầu bằng chữ, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch.",
        );
      }
      if (password && password.length < 6) throw fnError("invalid-argument", "Mật khẩu phải có ít nhất 6 ký tự.");
      const existing = parentAccountOfL(db, child.id);
      const taken = (name: string, exceptUid?: string) =>
        Object.entries(db.parentAccounts || {}).some(([id, a]) => id !== exceptUid && a.username === name);

      if (!existing) {
        if (!username || !password) throw fnError("invalid-argument", "Cần tên đăng nhập và mật khẩu để tạo tài khoản.");
        if (taken(username)) throw fnError("already-exists", "Tên đăng nhập này đã có người dùng. Hãy chọn tên khác.");
        const newUid = genId("local_parent_");
        const data = {
          childId: child.id,
          username,
          displayName,
          email: toParentEmail(username),
          createAt: LocalTimestamp.now(),
          updateAt: LocalTimestamp.now(),
          createById: uid,
          updateById: uid,
        };
        await localSetDoc("parentAccounts", newUid, data);
        setLocalPassword(data.email, password);
        return { data: { success: true, created: true, account: shapeParentAccountL(newUid, data) } };
      }

      const [accUid, acc] = existing;
      const update: Record<string, any> = { updateAt: LocalTimestamp.now(), updateById: uid, displayName };
      if (username && username !== acc.username) {
        if (taken(username, accUid)) throw fnError("already-exists", "Tên đăng nhập này đã có người dùng. Hãy chọn tên khác.");
        update.username = username;
        update.email = toParentEmail(username);
        const oldPw = getLocalPasswords()[String(acc.email || "").toLowerCase()];
        if (oldPw && !password) setLocalPassword(update.email, oldPw);
      }
      if (password) setLocalPassword(update.email || acc.email, password);
      await localUpdateDoc("parentAccounts", accUid, update);
      return {
        data: {
          success: true,
          created: false,
          passwordChanged: Boolean(password),
          account: shapeParentAccountL(accUid, { ...acc, ...update }),
        },
      };
    }

    case "parentAccountDelete": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin mới quản lý tài khoản phụ huynh.");
      const child = childOrThrowL(db, payload?.childId);
      const existing = parentAccountOfL(db, child.id);
      if (existing) await localDeleteDoc("parentAccounts", existing[0]);
      return { data: { success: true, deleted: { parentAccounts: existing ? 1 : 0 } } };
    }

    case "parentMessageSend": {
      const p = payload || {};
      const child = childOrThrowL(db, p.childId);
      if (!canSeeChildL({ ...currentUser, id: uid }, child)) throw fnError("permission-denied", "Bạn không phụ trách bé này.");
      const text = cleanTextL(p.text, 2000);
      if (!text) throw fnError("invalid-argument", "Tin nhắn đang trống.");
      const ref = checkMessageRefL(db, child.id, p.refType, p.refId, false);
      const id = genId();
      const data = {
        childId: child.id,
        fromParent: false,
        authorId: uid,
        authorName: currentUser?.fullName || "Giáo viên",
        text,
        ...ref,
        createAt: LocalTimestamp.now(),
      };
      await localSetDoc("parentMessages", id, data);
      return { data: { success: true, message: shapeMessageL(id, data) } };
    }

    case "homeworkSave": {
      const p = payload || {};
      const child = childOrThrowL(db, p.childId);
      if (!canTeachChildL({ ...currentUser, id: uid }, child)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được giao bài tập.");
      }
      const title = cleanTextL(p.title, 200);
      if (!title) throw fnError("invalid-argument", "Bài tập cần có tiêu đề.");
      const fields = {
        title,
        description: cleanTextL(p.description, 4000),
        videoUrl: cleanLinkL(p.videoUrl),
        dueDate: cleanDayL(p.dueDate),
        updateAt: LocalTimestamp.now(),
        updateById: uid,
      };
      if (p.videoUrl && !fields.videoUrl) throw fnError("invalid-argument", "Link video phải bắt đầu bằng http:// hoặc https://");
      if (p.id) {
        const hw = db.homeworks?.[String(p.id)];
        if (!hw || hw.childId !== child.id) throw fnError("not-found", "Không tìm thấy bài tập của bé.");
        await localUpdateDoc("homeworks", String(p.id), fields);
        return { data: { success: true, homework: shapeHomeworkL(String(p.id), { ...hw, ...fields }) } };
      }
      const id = genId();
      const data = {
        ...fields,
        childId: child.id,
        authorId: uid,
        authorName: currentUser?.fullName || "",
        doneAt: null,
        parentNote: "",
        createAt: LocalTimestamp.now(),
      };
      await localSetDoc("homeworks", id, data);
      return { data: { success: true, homework: shapeHomeworkL(id, data) } };
    }

    case "homeworkDelete": {
      const id = String(payload?.id || "");
      const hw = db.homeworks?.[id];
      if (!hw) return { data: { success: true, deleted: { homeworks: 0 } } };
      const child = childOrThrowL(db, hw.childId);
      if (!canTeachChildL({ ...currentUser, id: uid }, child)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được xoá bài tập.");
      }
      await localDeleteDoc("homeworks", id);
      return { data: { success: true, deleted: { homeworks: 1 } } };
    }

    case "announcementList": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin quản lý thông báo.");
      return {
        data: {
          success: true,
          announcements: Object.entries(db.announcements || {})
            .map(([id, d]) => shapeAnnouncementL(id, d, true))
            .sort(byAnnouncementL),
        },
      };
    }

    case "announcementSave": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin quản lý thông báo.");
      const p = payload || {};
      const title = cleanTextL(p.title, 200);
      if (!title) throw fnError("invalid-argument", "Thông báo cần có tiêu đề.");
      const audience = p.audience === "children" ? "children" : "all";
      const childIds: string[] =
        audience === "children"
          ? Array.from(new Set<string>((Array.isArray(p.childIds) ? p.childIds : []).filter((x: any) => typeof x === "string" && x))).slice(0, 300)
          : [];
      if (audience === "children" && !childIds.length) throw fnError("invalid-argument", "Hãy chọn ít nhất một bé nhận thông báo.");
      if (childIds.some((id) => !db.children?.[id])) throw fnError("invalid-argument", "Có bé không còn trong hệ thống.");
      const fields = {
        title,
        body: cleanTextL(p.body, 5000),
        audience,
        childIds,
        pinned: p.pinned === true,
        updateAt: LocalTimestamp.now(),
        updateById: uid,
      };
      if (p.id) {
        const cur = db.announcements?.[String(p.id)];
        if (!cur) throw fnError("not-found", "Không tìm thấy thông báo.");
        await localUpdateDoc("announcements", String(p.id), fields);
        return { data: { success: true, announcement: shapeAnnouncementL(String(p.id), { ...cur, ...fields }, true) } };
      }
      const id = genId();
      const data = { ...fields, authorId: uid, authorName: currentUser?.fullName || "", createAt: LocalTimestamp.now() };
      await localSetDoc("announcements", id, data);
      return { data: { success: true, announcement: shapeAnnouncementL(id, data, true) } };
    }

    case "announcementDelete": {
      if (!isAdmin) throw fnError("permission-denied", "Chỉ admin quản lý thông báo.");
      const id = String(payload?.id || "");
      const exists = Boolean(db.announcements?.[id]);
      if (exists) await localDeleteDoc("announcements", id);
      return { data: { success: true, deleted: { announcements: exists ? 1 : 0 } } };
    }

    case "childMediaList": {
      const child = childOrThrowL(db, payload?.childId);
      if (!canSeeChildL({ ...currentUser, id: uid }, child)) {
        throw fnError("permission-denied", "Bạn không phụ trách bé này.");
      }
      return {
        data: {
          success: true,
          items: childMediaL(db, child.id),
          canEdit: canTeachChildL({ ...currentUser, id: uid }, child),
          storageProvider: "local",
        },
      };
    }

    case "childMediaSignUpload": {
      const child = childOrThrowL(db, payload?.childId);
      if (!canTeachChildL({ ...currentUser, id: uid }, child)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được tải ảnh/video.");
      }
      return { data: { success: true, provider: "local", method: "LOCAL" } };
    }

    case "childMediaSave": {
      const p = payload || {};
      const child = childOrThrowL(db, p.childId);
      if (!canTeachChildL({ ...currentUser, id: uid }, child)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được lưu thư viện học tập.");
      }
      const today = new Date().toISOString().slice(0, 10);
      const fields = {
        kind: p.kind || "image",
        source: p.source === "link" ? "link" : "upload",
        provider: p.provider || "local",
        url: String(p.url || ""),
        rawUrl: String(p.rawUrl || p.url || ""),
        thumbUrl: String(p.thumbUrl || ""),
        publicId: cleanTextL(p.publicId, 300),
        storageKey: cleanTextL(p.storageKey, 400),
        title: cleanTextL(p.title, 200),
        note: cleanTextL(p.note, 2000),
        date: cleanDayL(p.date) || today,
        bytes: Math.max(0, Number(p.bytes) || 0),
        duration: Math.max(0, Number(p.duration) || 0),
        width: Math.max(0, Number(p.width) || 0),
        height: Math.max(0, Number(p.height) || 0),
        updateAt: LocalTimestamp.now(),
        updateById: uid,
      };
      if (p.id) {
        const cur = db.childMedia?.[String(p.id)];
        if (!cur || cur.childId !== child.id) throw fnError("not-found", "Không tìm thấy mục trong thư viện của bé.");
        const edit = { title: fields.title, note: fields.note, date: fields.date, updateAt: fields.updateAt, updateById: uid };
        await localUpdateDoc("childMedia", String(p.id), edit);
        return { data: { success: true, item: shapeChildMediaL(String(p.id), { ...cur, ...edit }) } };
      }
      const id = genId();
      const data = { ...fields, childId: child.id, authorId: uid, authorName: currentUser?.fullName || "Giáo viên", createAt: LocalTimestamp.now() };
      await localSetDoc("childMedia", id, data);
      return { data: { success: true, item: shapeChildMediaL(id, data) } };
    }

    case "childMediaDelete": {
      const id = String(payload?.id || "");
      const cur = db.childMedia?.[id];
      if (!cur) return { data: { success: true, deleted: { childMedia: 0 } } };
      const child = childOrThrowL(db, cur.childId);
      if (!canTeachChildL({ ...currentUser, id: uid }, child)) {
        throw fnError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được xoá mục này.");
      }
      await localDeleteDoc("childMedia", id);
      return { data: { success: true, deleted: { childMedia: 1 } } };
    }

    default:
      throw fnError("unimplemented", `Chưa hỗ trợ function ${name} ở chế độ local`);
  }
}
