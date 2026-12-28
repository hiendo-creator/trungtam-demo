/**
 * HVEDU v1.0 - Vercel Serverless Backend (/api/fn)
 * Thay thế hoàn toàn Firebase Cloud Functions — chạy miễn phí 0đ trên Vercel + Firebase Spark!
 *
 * Biến môi trường cần có trên Vercel (Project Settings -> Environment Variables):
 *   - FIREBASE_SERVICE_ACCOUNT_JSON   (toàn bộ nội dung JSON của serviceAccountKey.json)
 *   - CLOUDINARY_CLOUD_NAME
 *   - CLOUDINARY_API_KEY
 *   - CLOUDINARY_API_SECRET
 *   - GEMINI_API_KEY                  (tuỳ chọn, cho nút AI gợi ý nhận xét báo cáo)
 */

const admin = require("firebase-admin");
const cloudinary = require("cloudinary").v2;
const crypto = require("crypto");

function getAdminApp() {
  if (admin.apps.length > 0) return admin.app();

  let credential;
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
    const parsed = JSON.parse(raw);
    if (parsed.private_key) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
    }
    credential = admin.credential.cert(parsed);
  } else if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  ) {
    credential = admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    });
  } else {
    throw createApiError(
      "failed-precondition",
      "Chưa cấu hình FIREBASE_SERVICE_ACCOUNT_JSON trên Vercel Environment Variables."
    );
  }

  return admin.initializeApp({ credential });
}

function createApiError(code, message, status = 400) {
  const err = new Error(message);
  err.code = code.startsWith("functions/") ? code : `functions/${code}`;
  err.status = status;
  return err;
}

async function commitOperations(db, operations) {
  const CHUNK = 400;
  for (let i = 0; i < operations.length; i += CHUNK) {
    const batch = db.batch();
    for (const op of operations.slice(i, i + CHUNK)) {
      if (op.type === "set") {
        batch.set(op.ref, op.data, op.options || {});
      } else if (op.type === "update") {
        batch.update(op.ref, op.data);
      } else if (op.type === "delete") {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

async function touchMeta(db, names) {
  const FieldValue = admin.firestore.FieldValue;
  const ops = Array.from(new Set(names)).map((m) => ({
    type: "set",
    ref: db.collection("Meta").doc(m),
    data: { lastUpdated: FieldValue.serverTimestamp() },
    options: { merge: true },
  }));
  await commitOperations(db, ops);
}

/** Read many docs in one round trip (missing docs are returned with exists=false). */
async function getAllDocs(db, col, ids) {
  const unique = Array.from(new Set((ids || []).filter((id) => typeof id === "string" && id)));
  if (unique.length === 0) return [];
  return db.getAll(...unique.map((id) => db.collection(col).doc(id)));
}

const CHILD_STATUSES = ["studying", "paused"];

/**
 * Target bank v2: name/skill snapshot for plan rows, so plans and reports keep
 * their text when the bank is edited or a target is hidden.
 * - A target hidden from the bank (archived, or its skill archived) or missing
 *   cannot be ADDED to a plan.
 * - Targets already in the plan being edited (`grandfathered`) stay allowed and
 *   keep their previous snapshot when the bank no longer has them.
 */
/** Progress report: result level 1..5 (support level reached) or null. */
function normResultLevel(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

/** Snapshot fields of a plan row, only those it has (older rows have none). */
function pickSnapshot(row) {
  const out = {};
  for (const key of ["targetName", "skillId", "skillName", "fieldId"]) {
    if (row && typeof row[key] === "string" && row[key]) out[key] = row[key];
  }
  return out;
}

async function buildTargetSnapshots(db, targetIds, grandfathered = new Map()) {
  const targetSnaps = await getAllDocs(db, "targets", targetIds);
  const targets = new Map(targetSnaps.filter((d) => d.exists).map((d) => [d.id, d.data()]));
  const skillSnaps = await getAllDocs(
    db,
    "skills",
    Array.from(targets.values()).map((t) => t.skillId)
  );
  const skills = new Map(skillSnaps.filter((d) => d.exists).map((d) => [d.id, d.data()]));

  const snapshots = new Map();
  const rejected = [];
  for (const targetId of new Set(targetIds.filter(Boolean))) {
    const target = targets.get(targetId);
    const skill = target && target.skillId ? skills.get(target.skillId) : undefined;
    const hidden =
      !target || target.archived === true || (target.skillId && (!skill || skill.archived === true));
    const old = grandfathered.get(targetId);
    if (hidden && !old) {
      rejected.push((target && target.name) || targetId);
      continue;
    }
    snapshots.set(targetId, {
      targetName: (old && old.targetName) || (target && target.name) || "",
      skillId: (old && old.skillId) || (target && target.skillId) || "",
      skillName: (old && old.skillName) || (skill && skill.name) || "",
      fieldId: (old && old.fieldId) || (target && target.fieldId) || "",
    });
  }
  if (rejected.length) {
    throw createApiError(
      "failed-precondition",
      `Có ${rejected.length} mục tiêu đã bị ẩn khỏi ngân hàng, không thể thêm vào kế hoạch: ` +
        rejected.slice(0, 3).map((n) => `"${String(n).slice(0, 60)}"`).join(", ") +
        (rejected.length > 3 ? "…" : "") +
        ". Vui lòng xóa chúng khỏi giỏ."
    );
  }
  return snapshots;
}

function fallbackGoalSummary({ domain, supportText, teachingContent, teacherBullets }) {
  return `Ở lĩnh vực ${domain}, trẻ được hướng dẫn nội dung "${teachingContent}" với mức độ hỗ trợ ${supportText.toLowerCase()}. Qua quá trình can thiệp, giáo viên ghi nhận: ${teacherBullets.join("; ")}. Giáo viên sẽ tiếp tục theo dõi và phối hợp cùng gia đình để củng cố kỹ năng này cho trẻ.`;
}

function configureCloudinary() {
  const cloud_name = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const api_key = (process.env.CLOUDINARY_API_KEY || "").trim();
  const api_secret = (process.env.CLOUDINARY_API_SECRET || "").trim();

  if (!cloud_name || !api_key || !api_secret) {
    throw createApiError(
      "failed-precondition",
      "Chưa cấu hình CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET trên Vercel."
    );
  }

  cloudinary.config({ cloud_name, api_key, api_secret });
}

function buildGoalPrompt(data) {
  return `
Bạn là chuyên viên giáo dục đặc biệt giàu kinh nghiệm đang viết phần "Tổng kết" trong báo cáo can thiệp cá nhân cho trẻ.

Nhiệm vụ:
Dựa vào các dữ liệu được cung cấp, hãy viết phần "Tổng kết" phù hợp cho mục tiêu can thiệp.

Dữ liệu:
- Lĩnh vực: ${data.domain}
- Mức độ hỗ trợ: ${data.supportText}
- Nội dung dạy/can thiệp: ${data.teachingContent}
- Ghi chú/gạch đầu dòng của giáo viên:
${data.teacherBullets.map((item, index) => `${index + 1}. ${item}`).join("\n")}

Yêu cầu:
- Viết thành 1 đoạn văn hoàn chỉnh.
- Không gạch đầu dòng.
- Văn phong chuyên môn, nhẹ nhàng, dễ hiểu cho phụ huynh.
- Dựa sát vào dữ liệu được cung cấp.
- Có thể diễn đạt lại ý của giáo viên cho mạch lạc hơn.
- Có thể thêm số liệu, phần trăm, số cơ hội, số lần duy trì nếu dữ liệu giáo viên có đề cập.
- Không tự tạo số liệu nếu dữ liệu không có.
- Không tự thêm nhận xét chuyên môn ngoài dữ liệu được cung cấp.
- Nếu dữ liệu còn ít, viết thận trọng, không suy diễn quá mức.
- Độ dài khoảng 4–7 câu.
- Chỉ viết phần tổng kết, không viết tiêu đề.

Chỉ trả về JSON hợp lệ theo format:
{
  "summary": "..."
}
`;
}

// ---------------------------------------------------------------------------
// Public website (homepage + blog). Mirrored in src/firebase/localStore.ts.
// Content editors = admin, or any staff with users.contentEditor == true.
// ---------------------------------------------------------------------------

function canEditContent(user) {
  return Boolean(user && (user.role === "admin" || user.contentEditor === true));
}

function requireContentEditor(user) {
  if (!canEditContent(user)) {
    throw createApiError("permission-denied", "Bạn chưa được cấp quyền Biên tập nội dung.", 403);
  }
}

function siteStr(v, max) {
  return String(v == null ? "" : v).trim().slice(0, max);
}

function siteSlugify(text) {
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

function siteHtmlText(html) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

const SITE_POST_HTML_MAX = 600000;

/** Validate and shape a post save request. Throws a Vietnamese message on bad input. */
function buildSitePost(p) {
  const title = siteStr(p.title, 200);
  if (!title) throw createApiError("invalid-argument", "Bài viết cần có tiêu đề.");
  const html = String(p.contentHtml || "");
  if (html.length > SITE_POST_HTML_MAX) {
    throw createApiError("invalid-argument", "Nội dung bài quá dài. Hãy tách thành nhiều bài.");
  }
  if (/src\s*=\s*["']data:/i.test(html)) {
    throw createApiError("invalid-argument", "Ảnh trong bài phải được tải lên thư viện ảnh, không dán trực tiếp.");
  }
  const text = siteHtmlText(html);
  const tags = Array.from(
    new Set((Array.isArray(p.tags) ? p.tags : []).map((t) => siteStr(String(t).replace(/\s+/g, " "), 40)).filter(Boolean)),
  ).slice(0, 12);
  const excerpt = siteStr(p.excerpt, 400) || (text.length > 200 ? `${text.slice(0, 197)}…` : text);
  return {
    title,
    html,
    baseSlug: siteSlugify(p.slug || title),
    fields: {
      title,
      excerpt,
      coverUrl: siteStr(p.coverUrl, 2000),
      tags,
      status: p.status === "published" ? "published" : "draft",
      featured: p.featured === true,
      seoTitle: siteStr(p.seoTitle, 120),
      seoDescription: siteStr(p.seoDescription, 300),
      readMinutes: Math.max(1, Math.round(text.split(" ").filter(Boolean).length / 220)),
    },
  };
}

/** Keep exactly the homepage shape, with length caps, whatever the client sent. */
function cleanSiteHome(c) {
  c = c && typeof c === "object" ? c : {};
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const list = (v, max, map) => (Array.isArray(v) ? v.slice(0, max).map((x) => map(obj(x))) : []);
  const hero = obj(c.hero);
  const about = obj(c.about);
  const parentGallery = obj(c.parentGallery);
  const contact = obj(c.contact);
  return {
    hero: {
      eyebrow: siteStr(hero.eyebrow, 160),
      title: siteStr(hero.title, 160),
      highlight: siteStr(hero.highlight, 80),
      subtitle: siteStr(hero.subtitle, 500),
      imageUrl: siteStr(hero.imageUrl, 2000),
    },
    stats: list(c.stats, 6, (s) => ({ value: siteStr(s.value, 30), label: siteStr(s.label, 120) })),
    about: {
      title: siteStr(about.title, 160),
      body: siteStr(about.body, 1500),
      points: (Array.isArray(about.points) ? about.points : []).slice(0, 8).map((x) => siteStr(x, 200)),
      imageUrl: siteStr(about.imageUrl, 2000),
    },
    programs: list(c.programs, 12, (s) => ({
      title: siteStr(s.title, 120),
      body: siteStr(s.body, 500),
      imageUrl: siteStr(s.imageUrl, 2000),
    })),
    steps: list(c.steps, 8, (s) => ({ title: siteStr(s.title, 120), body: siteStr(s.body, 400) })),
    team: list(c.team, 30, (s) => ({
      name: siteStr(s.name, 120),
      title: siteStr(s.title, 200),
      photoUrl: siteStr(s.photoUrl, 2000),
      years: siteStr(s.years, 60),
      credentials: (Array.isArray(s.credentials) ? s.credentials : []).slice(0, 30).map((x) => siteStr(x, 300)),
    })),
    teacherShares: list(c.teacherShares, 12, (s) => ({
      quote: siteStr(s.quote, 1200),
      author: siteStr(s.author, 120),
      role: siteStr(s.role, 160),
      photoUrl: siteStr(s.photoUrl, 2000),
    })),
    parentGallery: {
      title: siteStr(parentGallery.title, 180),
      intro: siteStr(parentGallery.intro, 1800),
      items: list(parentGallery.items, 30, (s) => ({
        imageUrl: siteStr(s.imageUrl, 2000),
        caption: siteStr(s.caption, 200),
      })),
    },
    testimonials: list(c.testimonials, 12, (s) => ({
      quote: siteStr(s.quote, 800),
      author: siteStr(s.author, 120),
      relation: siteStr(s.relation, 120),
      imageUrl: siteStr(s.imageUrl, 2000),
    })),
    videos: list(c.videos, 12, (s) => ({ url: siteStr(s.url, 300), title: siteStr(s.title, 160) })),
    contact: {
      address: siteStr(contact.address, 300),
      phone: siteStr(contact.phone, 40),
      zalo: siteStr(contact.zalo, 200),
      email: siteStr(contact.email, 150),
      facebook: siteStr(contact.facebook, 300),
      youtube: siteStr(contact.youtube, 300),
      tiktok: siteStr(contact.tiktok, 300),
      hours: siteStr(contact.hours, 200),
      mapEmbedUrl: siteStr(contact.mapEmbedUrl, 2000),
    },
  };
}

// ---------------------------------------------------------------------------
// Parent portal: one login per child (username + password). Mirrored in
// src/firebase/localStore.ts. Parents have NO Firestore rights (rules deny
// them everything but their own parentAccounts doc): all they see comes from
// the parent actions below, which only ever read their own child and only
// approved plans/reports.
// Collections: parentAccounts/{uid}, parentMessages, homeworks, announcements.
// ---------------------------------------------------------------------------

const PARENT_EMAIL_DOMAIN = "phuhuynh.trungtamdemo.local";
const PARENT_USERNAME_RE = /^[a-z][a-z0-9._-]{2,29}$/;
const parentEmailOf = (username) => `${username}@${PARENT_EMAIL_DOMAIN}`;

function toMillis(t) {
  if (!t) return 0;
  if (typeof t === "number") return t;
  if (typeof t.toMillis === "function") return t.toMillis();
  if (typeof t._seconds === "number") return t._seconds * 1000;
  if (typeof t.seconds === "number") return t.seconds * 1000;
  return 0;
}

function cleanText(v, max) {
  return String(v == null ? "" : v).trim().slice(0, max);
}

function cleanLink(v) {
  const s = cleanText(v, 500);
  return /^https?:\/\/\S+$/i.test(s) ? s : "";
}

function cleanDay(v) {
  const s = cleanText(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function canSeeChildDoc(user, child) {
  if (!user || !child) return false;
  if (user.role === "admin") return true;
  return (child.teacherIds || []).includes(user.id) || (child.managerIds || []).includes(user.id);
}

function canTeachChildDoc(user, child) {
  if (!user || !child) return false;
  return user.role === "admin" || (child.teacherIds || []).includes(user.id);
}

async function loadChildOrThrow(db, childId) {
  if (!childId || typeof childId !== "string") throw createApiError("invalid-argument", "Thiếu mã trẻ.");
  const snap = await db.collection("children").doc(childId).get();
  if (!snap.exists) throw createApiError("not-found", "Không tìm thấy trẻ.", 404);
  return { id: snap.id, ...snap.data() };
}

const shapeParentAccount = (id, d) => ({
  uid: id,
  childId: d.childId,
  username: d.username || "",
  displayName: d.displayName || "",
  createAt: toMillis(d.createAt),
  lastSeenAt: toMillis(d.lastSeenAt),
});

const shapeMessage = (id, d) => ({
  id,
  childId: d.childId,
  fromParent: d.fromParent === true,
  authorId: d.authorId || "",
  authorName: d.authorName || "",
  text: d.text || "",
  refType: d.refType || "",
  refId: d.refId || "",
  refLabel: d.refLabel || "",
  createAt: toMillis(d.createAt),
});

const shapeHomework = (id, d) => ({
  id,
  childId: d.childId,
  title: d.title || "",
  description: d.description || "",
  videoUrl: d.videoUrl || "",
  dueDate: d.dueDate || "",
  authorId: d.authorId || "",
  authorName: d.authorName || "",
  createAt: toMillis(d.createAt),
  updateAt: toMillis(d.updateAt),
  doneAt: toMillis(d.doneAt),
  parentNote: d.parentNote || "",
});

/** forStaff: include the audience list (parents never see other children's ids). */
const shapeAnnouncement = (id, d, forStaff) => ({
  id,
  title: d.title || "",
  body: d.body || "",
  audience: d.audience === "children" ? "children" : "all",
  ...(forStaff ? { childIds: Array.isArray(d.childIds) ? d.childIds : [] } : {}),
  pinned: d.pinned === true,
  authorName: d.authorName || "",
  createAt: toMillis(d.createAt),
});

const byCreateAsc = (a, b) => a.createAt - b.createAt;
const byCreateDesc = (a, b) => b.createAt - a.createAt;
const byAnnouncement = (a, b) => (a.pinned === b.pinned ? b.createAt - a.createAt : a.pinned ? -1 : 1);

async function findParentAccount(db, childId) {
  const snap = await db.collection("parentAccounts").where("childId", "==", childId).limit(1).get();
  return snap.empty ? null : snap.docs[0];
}

async function listChildMessages(db, childId) {
  const snap = await db.collection("parentMessages").where("childId", "==", childId).get();
  return snap.docs.map((d) => shapeMessage(d.id, d.data())).sort(byCreateAsc).slice(-300);
}

async function listChildHomeworks(db, childId) {
  const snap = await db.collection("homeworks").where("childId", "==", childId).get();
  return snap.docs.map((d) => shapeHomework(d.id, d.data())).sort(byCreateDesc);
}

// ---------------------------------------------------------------------------
// Learning Library ("Thư viện học tập" — childMedia collection)
// Supports: direct upload (Cloudinary now, Cloudflare R2 automatically when
// R2_* env vars are set) + external links (YouTube, Google Drive).
// ---------------------------------------------------------------------------

function hasR2Config() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET &&
      process.env.R2_PUBLIC_URL,
  );
}

const r2Hmac = (key, msg) => crypto.createHmac("sha256", key).update(msg).digest();
const r2Sha256 = (msg) => crypto.createHash("sha256").update(msg).digest("hex");
const r2EncodePath = (key) => key.split("/").map(encodeURIComponent).join("/");

function signR2Request({ method, key, contentType, expiresIn = 900, presign = false }) {
  const accountId = process.env.R2_ACCOUNT_ID.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY.trim();
  const bucket = process.env.R2_BUCKET.trim();
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(bucket)}/${r2EncodePath(key)}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const signingKey = r2Hmac(
    r2Hmac(r2Hmac(r2Hmac("AWS4" + secretAccessKey, dateStamp), "auto"), "s3"),
    "aws4_request",
  );

  if (presign) {
    const query = [
      ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
      ["X-Amz-Credential", `${accessKeyId}/${scope}`],
      ["X-Amz-Date", amzDate],
      ["X-Amz-Expires", String(expiresIn)],
      ["X-Amz-SignedHeaders", "host"],
    ]
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&");
    const canonicalReq = [method, canonicalUri, query, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
    const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, r2Sha256(canonicalReq)].join("\n");
    const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");
    return `https://${host}${canonicalUri}?${query}&X-Amz-Signature=${signature}`;
  }

  const payloadHash = r2Sha256("");
  const headers = { host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (contentType) headers["content-type"] = contentType;
  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");
  const canonicalReq = [method, canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, r2Sha256(canonicalReq)].join("\n");
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

async function deleteR2Object(storageKey) {
  if (!storageKey || !hasR2Config()) return;
  const req = signR2Request({ method: "DELETE", key: storageKey });
  await fetch(req.url, { method: "DELETE", headers: req.headers }).catch((e) =>
    console.warn("[deleteR2Object]", e && e.message),
  );
}

function optimizeCloudinaryMediaUrls(kind, secureUrl, publicId) {
  if (!secureUrl || !secureUrl.includes("res.cloudinary.com")) {
    return { url: secureUrl || "", thumbUrl: "" };
  }
  if (kind === "video") {
    const url = secureUrl.includes("/video/upload/")
      ? secureUrl.replace("/video/upload/", "/video/upload/c_limit,w_720,q_auto:eco,vc_auto,f_mp4/")
      : secureUrl;
    const thumbUrl = secureUrl.includes("/video/upload/")
      ? secureUrl
          .replace("/video/upload/", "/video/upload/so_1,w_640,c_limit,q_auto,f_jpg/")
          .replace(/\.[a-z0-9]+(\?.*)?$/i, ".jpg")
      : "";
    return { url, thumbUrl };
  }
  const url = secureUrl.includes("/image/upload/")
    ? secureUrl.replace("/image/upload/", "/image/upload/c_limit,w_1280,q_auto:good,f_auto/")
    : secureUrl;
  const thumbUrl = secureUrl.includes("/image/upload/")
    ? secureUrl.replace("/image/upload/", "/image/upload/c_limit,w_640,q_auto:good,f_auto/")
    : secureUrl;
  return { url, thumbUrl };
}

function shapeChildMedia(id, d) {
  return {
    id,
    childId: d.childId || "",
    kind: d.kind || "image",
    source: d.source || "upload",
    provider: d.provider || "cloudinary",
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
    createAt: toMillis(d.createAt),
    updateAt: toMillis(d.updateAt),
  };
}

const byMediaDesc = (a, b) => (b.date || "").localeCompare(a.date || "") || b.createAt - a.createAt;

async function listChildMedia(db, childId) {
  const snap = await db.collection("childMedia").where("childId", "==", childId).get();
  return snap.docs.map((d) => shapeChildMedia(d.id, d.data())).sort(byMediaDesc);
}

async function listChildAnnouncements(db, childId) {
  const [all, mine] = await Promise.all([
    db.collection("announcements").where("audience", "==", "all").get(),
    db.collection("announcements").where("childIds", "array-contains", childId).get(),
  ]);
  const map = new Map();
  [...all.docs, ...mine.docs].forEach((d) => map.set(d.id, shapeAnnouncement(d.id, d.data(), false)));
  return Array.from(map.values()).sort(byAnnouncement).slice(0, 50);
}

/** A message may point at one of the child's plans/reports (parents: approved only). */
async function checkMessageRef(db, childId, refType, refId, approvedOnly) {
  if (!refType || !refId) return { refType: "", refId: "", refLabel: "" };
  if (!["plan", "report"].includes(refType)) throw createApiError("invalid-argument", "Liên kết không hợp lệ.");
  const snap = await db.collection(refType === "plan" ? "plans" : "reports").doc(String(refId)).get();
  const d = snap.exists ? snap.data() : null;
  if (!d || d.childId !== childId || (approvedOnly && d.status !== "approved")) {
    throw createApiError("invalid-argument", "Kế hoạch / báo cáo không thuộc về bé.");
  }
  return {
    refType,
    refId: snap.id,
    refLabel: `${refType === "plan" ? "Kế hoạch" : "Báo cáo"} ${d.title || ""}`.trim(),
  };
}

/** Everything the parent portal shows, for one child. Only approved plans/reports. */
async function buildParentPortal(db, account) {
  const childId = account.childId;
  const child = await loadChildOrThrow(db, childId);
  const byChild = (col) => db.collection(col).where("childId", "==", childId).get();
  const [plansS, planTasksS, reportsS, reportTasksS, fieldsS, interventionsS, teacherSnaps, homeworks, messages, announcements, media] =
    await Promise.all([
      byChild("plans"),
      byChild("planTasks"),
      byChild("reports"),
      byChild("reportTasks"),
      db.collection("fields").get(),
      db.collection("interventions").get(),
      getAllDocs(db, "users", child.teacherIds || []),
      listChildHomeworks(db, childId),
      listChildMessages(db, childId),
      listChildAnnouncements(db, childId),
      listChildMedia(db, childId),
    ]);

  const userName = new Map(teacherSnaps.filter((d) => d.exists).map((d) => [d.id, d.data().fullName || ""]));
  const plans = plansS.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.status === "approved");
  const reports = reportsS.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => r.status === "approved");
  const planIds = new Set(plans.map((p) => p.id));
  const reportIds = new Set(reports.map((r) => r.id));
  // All rows are kept for lookups (a report row reads its plan row); only approved plans are output.
  const planTasks = planTasksS.docs.map((d) => ({ id: d.id, ...d.data() }));
  const planTaskById = new Map(planTasks.map((t) => [t.id, t]));
  const reportTasks = reportTasksS.docs.map((d) => ({ id: d.id, ...d.data() })).filter((t) => reportIds.has(t.reportId));

  // Older rows have no name snapshot: fill it from the bank.
  const rowInfo = (row) => {
    const pt = row.planTaskId ? planTaskById.get(row.planTaskId) || {} : {};
    return {
      targetId: row.targetId || pt.targetId || "",
      targetName: row.targetName || pt.targetName || "",
      skillId: row.skillId || pt.skillId || "",
      skillName: row.skillName || pt.skillName || "",
      fieldId: row.fieldId || pt.fieldId || "",
    };
  };
  const needTarget = new Set();
  [...planTasks.filter((t) => planIds.has(t.planId)), ...reportTasks].forEach((row) => {
    const info = rowInfo(row);
    if (info.targetId && (!info.targetName || !info.fieldId)) needTarget.add(info.targetId);
  });
  const targetSnaps = await getAllDocs(db, "targets", Array.from(needTarget));
  const targetById = new Map(targetSnaps.filter((d) => d.exists).map((d) => [d.id, d.data()]));
  const skillSnaps = await getAllDocs(
    db,
    "skills",
    Array.from(targetById.values()).map((t) => t.skillId),
  );
  const skillById = new Map(skillSnaps.filter((d) => d.exists).map((d) => [d.id, d.data()]));
  const names = (row) => {
    const info = rowInfo(row);
    const t = targetById.get(info.targetId);
    const s = t ? skillById.get(t.skillId) : null;
    return {
      targetName: info.targetName || (t && t.name) || "",
      skillName: info.skillName || (s && s.name) || "",
      fieldId: info.fieldId || (t && t.fieldId) || (s && s.fieldId) || "",
    };
  };

  const authorName = (id) => userName.get(id) || "";
  const outPlans = plans
    .map((p) => ({
      id: p.id,
      title: p.title || "",
      note: p.note || "",
      authorName: authorName(p.authorId),
      createAt: toMillis(p.createAt),
      updateAt: toMillis(p.updateAt),
      rows: planTasks
        .filter((t) => t.planId === p.id)
        .map((t) => ({
          id: t.id,
          ...names(t),
          intervention: t.intervention || "",
          content: t.content || "",
          note: t.note || "",
        })),
    }))
    .sort(byCreateDesc);
  const outReports = reports
    .map((r) => ({
      id: r.id,
      title: r.title || "",
      planId: r.planId || "",
      authorName: authorName(r.authorId),
      createAt: toMillis(r.createAt),
      updateAt: toMillis(r.updateAt),
      rows: reportTasks
        .filter((t) => t.reportId === r.id)
        .map((t) => {
          const pt = planTaskById.get(t.planTaskId) || {};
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
    .sort(byCreateDesc);

  const levelNames = {};
  interventionsS.docs.forEach((d) => {
    const it = d.data();
    const lv = Number(it.level);
    if (Number.isInteger(lv) && lv >= 1 && lv <= 5 && it.name) levelNames[lv] = String(it.name);
  });

  return {
    account: shapeParentAccount(account.uid, account),
    child: {
      id: child.id,
      fullName: child.fullName || "",
      shortName: child.shortName || "",
      avatar: child.avatar || "",
      birth: typeof child.birth === "string" ? child.birth : toMillis(child.birth),
      gender: child.gender || "",
      status: child.status || "",
    },
    teachers: teacherSnaps
      .filter((d) => d.exists)
      .map((d) => {
        const u = d.data();
        return { id: d.id, fullName: u.fullName || "", position: u.position || "", avatar: u.avatar || "" };
      }),
    fields: fieldsS.docs.map((d) => {
      const f = d.data();
      return { id: d.id, name: f.name || "", order: Number(f.order) || 0 };
    }),
    levelNames,
    plans: outPlans,
    reports: outReports,
    homeworks,
    messages,
    announcements,
    media,
  };
}

/** Actions a parent account may call. Nothing else is reachable for parents. */
async function handleParentFunction(name, payload, ctx) {
  const { db, account } = ctx;
  const FieldValue = admin.firestore.FieldValue;
  const childId = account.childId;
  payload = payload || {};

  switch (name) {
    case "parentPortal": {
      const data = await buildParentPortal(db, account);
      // "Lần mở gần nhất" for the staff side; at most one write per hour.
      if (Date.now() - toMillis(account.lastSeenAt) > 60 * 60 * 1000) {
        await db
          .collection("parentAccounts")
          .doc(account.uid)
          .update({ lastSeenAt: FieldValue.serverTimestamp() })
          .catch(() => undefined);
      }
      return { success: true, ...data };
    }

    case "parentSendMessage": {
      const text = cleanText(payload.text, 2000);
      if (!text) throw createApiError("invalid-argument", "Tin nhắn đang trống.");
      const ref = await checkMessageRef(db, childId, payload.refType, payload.refId, true);
      const docRef = db.collection("parentMessages").doc();
      const data = {
        childId,
        fromParent: true,
        authorId: account.uid,
        authorName: account.displayName || "Phụ huynh",
        text,
        ...ref,
        createAt: FieldValue.serverTimestamp(),
      };
      await docRef.set(data);
      return { success: true, message: shapeMessage(docRef.id, { ...data, createAt: Date.now() }) };
    }

    case "parentHomeworkDone": {
      const ref = db.collection("homeworks").doc(String(payload.id || ""));
      const snap = await ref.get();
      if (!snap.exists || snap.data().childId !== childId) {
        throw createApiError("not-found", "Không tìm thấy bài tập.", 404);
      }
      const done = payload.done === true;
      const update = {
        doneAt: done ? FieldValue.serverTimestamp() : null,
        parentNote: cleanText(payload.note, 1000),
      };
      await ref.update(update);
      return {
        success: true,
        homework: shapeHomework(snap.id, { ...snap.data(), ...update, doneAt: done ? Date.now() : 0 }),
      };
    }

    default:
      throw createApiError("permission-denied", "Tài khoản phụ huynh không dùng được chức năng này.", 403);
  }
}

async function handleFunction(name, payload, ctx) {
  const { db, auth, uid, currentUser, isAdmin } = ctx;
  const FieldValue = admin.firestore.FieldValue;

  switch (name) {
    case "createStaffAccount": {
      if (!isAdmin) {
        throw createApiError("permission-denied", "Chỉ admin mới được tạo tài khoản", 403);
      }

      const {
        email,
        password,
        fullName,
        position,
        phone,
        role = "teacher",
        shortName = "",
        birth = "",
        gender = "",
        avatar = "",
      } = payload || {};

      if (!email || !password || !fullName) {
        throw createApiError("invalid-argument", "Thiếu thông tin email, mật khẩu hoặc họ tên");
      }
      if (!["admin", "teacher"].includes(role)) {
        // Parent accounts are not supported yet: never silently grant staff access.
        throw createApiError("invalid-argument", "Hệ thống hiện chỉ hỗ trợ tài khoản Admin hoặc Giáo viên.");
      }
      if (String(password).length < 6) {
        throw createApiError("invalid-argument", "Mật khẩu phải có ít nhất 6 ký tự.");
      }

      let createdUid = null;
      try {
        const userRecord = await auth.createUser({
          email: String(email).trim(),
          password: String(password),
          displayName: String(fullName).trim(),
        });
        createdUid = userRecord.uid;

        await db.collection("users").doc(userRecord.uid).set({
          fullName: String(fullName).trim(),
          shortName: String(shortName || "").trim(),
          email: String(email).trim(),
          position: String(position || "Giáo viên").trim(),
          phone: String(phone || "").trim(),
          birth: String(birth || "").trim(),
          gender: String(gender || "").trim(),
          avatar: String(avatar || ""),
          role: role === "admin" ? "admin" : "teacher",
          createAt: FieldValue.serverTimestamp(),
          updateAt: FieldValue.serverTimestamp(),
          updateById: uid,
        });

        await touchMeta(db, ["users"]);

        return {
          success: true,
          uid: userRecord.uid,
          message: "Tạo tài khoản thành công.",
        };
      } catch (err) {
        if (err.code === "auth/email-already-exists") {
          throw createApiError("already-exists", "Email này đã tồn tại trong hệ thống.");
        }
        if (err.code === "auth/invalid-email") {
          throw createApiError("invalid-argument", "Email không hợp lệ.");
        }
        if (createdUid) {
          // Firestore write failed after the Auth user was created: roll back so
          // the email can be reused and no login exists without a profile.
          await auth.deleteUser(createdUid).catch(() => undefined);
        }
        throw createApiError("internal", err.message || "Tạo tài khoản thất bại.", 500);
      }
    }

    case "createPlanFromCarts": {
      const { title, childId, carts, note } = payload || {};
      if (!title || !childId || !Array.isArray(carts) || carts.length === 0) {
        throw createApiError("invalid-argument", "Dữ liệu kế hoạch không hợp lệ.");
      }
      const cleanNote = typeof note === "string" ? note.trim().slice(0, 2000) : "";

      const childSnap = await db.collection("children").doc(childId).get();
      if (!childSnap.exists) {
        throw createApiError("not-found", "Không tìm thấy hồ sơ trẻ.", 404);
      }
      const child = { id: childSnap.id, ...childSnap.data() };
      const teacherIds = Array.isArray(child.teacherIds) ? child.teacherIds : [];
      const managerIds = Array.isArray(child.managerIds) ? child.managerIds : [];

      if (!isAdmin && !teacherIds.includes(uid)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền tạo kế hoạch cho trẻ này.", 403);
      }

      // Only carts that really belong to this child may be deleted.
      const cartSnaps = await getAllDocs(db, "carts", carts.map((c) => c && c.id));
      const deletableCartIds = new Set(
        cartSnaps.filter((d) => d.exists && d.data().childId === child.id).map((d) => d.id)
      );

      const snapshots = await buildTargetSnapshots(db, carts.map((c) => c && c.targetId));

      const planRef = db.collection("plans").doc();
      const ops = [
        {
          type: "set",
          ref: planRef,
          data: {
            type: "KH",
            title,
            childId: child.id,
            teacherIds,
            managerIds,
            authorId: uid,
            status: "pending",
            comment: "",
            note: cleanNote,
            updateById: uid,
            createAt: FieldValue.serverTimestamp(),
            updateAt: FieldValue.serverTimestamp(),
          },
        },
      ];

      for (const cart of carts) {
        if (!cart.targetId) continue;
        ops.push({
          type: "set",
          ref: db.collection("planTasks").doc(),
          data: {
            content: cart.content || "",
            intervention: cart.intervention || "",
            note: typeof cart.note === "string" ? cart.note.trim().slice(0, 2000) : "",
            teacherIds,
            managerIds,
            authorId: uid,
            planId: planRef.id,
            targetId: cart.targetId,
            ...snapshots.get(cart.targetId),
            childId: child.id,
            createAt: FieldValue.serverTimestamp(),
            updateAt: FieldValue.serverTimestamp(),
          },
        });
        if (cart.id && deletableCartIds.has(cart.id)) {
          ops.push({ type: "delete", ref: db.collection("carts").doc(cart.id) });
        }
      }

      await commitOperations(db, ops);
      await touchMeta(db, ["plans", "carts"]);

      return {
        success: true,
        planId: planRef.id,
        message: "Thêm mới kế hoạch thành công.",
      };
    }

    case "updatePlanFromCarts": {
      const { planId, childId, carts, title, note } = payload || {};
      if (!planId || !childId || !Array.isArray(carts) || !title) {
        throw createApiError("invalid-argument", "Dữ liệu cập nhật kế hoạch không hợp lệ.");
      }
      const hasNote = typeof note === "string";
      const cleanNote = hasNote ? note.trim().slice(0, 2000) : undefined;

      const [planSnap, childSnap] = await Promise.all([
        db.collection("plans").doc(planId).get(),
        db.collection("children").doc(childId).get(),
      ]);

      if (!planSnap.exists) throw createApiError("not-found", "Không tìm thấy kế hoạch.", 404);
      if (!childSnap.exists) throw createApiError("not-found", "Không tìm thấy trẻ.", 404);

      const plan = planSnap.data();
      const child = { id: childSnap.id, ...childSnap.data() };
      const teacherIds = Array.isArray(child.teacherIds) ? child.teacherIds : [];
      const managerIds = Array.isArray(child.managerIds) ? child.managerIds : [];

      if (
        !isAdmin &&
        !(plan.teacherIds || []).includes(uid) &&
        !teacherIds.includes(uid)
      ) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền cập nhật kế hoạch này.", 403);
      }

      if (plan.childId !== childId) {
        throw createApiError("invalid-argument", "Kế hoạch không thuộc về trẻ này.");
      }

      if (plan.status !== "pending") {
        throw createApiError("failed-precondition", "Chỉ được chỉnh sửa kế hoạch đang chờ duyệt.");
      }

      // In edit mode the payload mixes existing planTasks (ids of planTasks) and
      // targets newly picked from the bank (real carts). Delete only those carts;
      // the author's other draft carts for this child are left untouched.
      const [oldTasksSnap, cartSnaps] = await Promise.all([
        db.collection("planTasks").where("planId", "==", planId).get(),
        getAllDocs(db, "carts", carts.map((c) => c && c.id)),
      ]);
      const cartsToDelete = cartSnaps.filter((d) => d.exists && d.data().childId === childId);
      // Rows already in this plan keep their target even if it was hidden since.
      const grandfathered = new Map(
        oldTasksSnap.docs.map((d) => {
          const t = d.data();
          return [t.targetId, t];
        })
      );
      const snapshots = await buildTargetSnapshots(
        db,
        carts.map((c) => c && c.targetId),
        grandfathered
      );

      const ops = [
        {
          type: "update",
          ref: planSnap.ref,
          data: {
            title,
            ...(hasNote ? { note: cleanNote } : {}),
            managerIds,
            updateById: uid,
            updateAt: FieldValue.serverTimestamp(),
          },
        },
      ];

      oldTasksSnap.docs.forEach((d) => ops.push({ type: "delete", ref: d.ref }));
      cartsToDelete.forEach((d) => ops.push({ type: "delete", ref: d.ref }));

      for (const cart of carts) {
        if (!cart.targetId) continue;
        ops.push({
          type: "set",
          ref: db.collection("planTasks").doc(),
          data: {
            childId: child.id,
            planId,
            targetId: cart.targetId,
            ...snapshots.get(cart.targetId),
            teacherIds,
            managerIds,
            authorId: uid,
            content: cart.content || "",
            intervention: cart.intervention || "",
            note: typeof cart.note === "string" ? cart.note.trim().slice(0, 2000) : "",
            createAt: FieldValue.serverTimestamp(),
            updateAt: FieldValue.serverTimestamp(),
          },
        });
      }

      await commitOperations(db, ops);
      await touchMeta(db, ["plans", "carts"]);

      return { success: true, planId, message: "Cập nhật kế hoạch thành công." };
    }

    case "deletePlan": {
      const { planId } = payload || {};
      if (!planId) throw createApiError("invalid-argument", "Thiếu planId.");

      const planSnap = await db.collection("plans").doc(planId).get();
      if (!planSnap.exists) throw createApiError("not-found", "Không tìm thấy kế hoạch.", 404);

      const plan = planSnap.data();
      const canDelete =
        isAdmin ||
        (plan.teacherIds || []).includes(uid) ||
        plan.authorId === uid;

      if (!canDelete) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền xóa kế hoạch này.", 403);
      }

      if (!isAdmin && plan.status !== "pending") {
        throw createApiError("failed-precondition", "Chỉ được xóa kế hoạch đang chờ duyệt.");
      }

      const [tasksSnap, commentsSnap, reportsSnap, reportTasksSnap, reportSavedsSnap] =
        await Promise.all([
          db.collection("planTasks").where("planId", "==", planId).get(),
          db.collection("comments").where("_id", "==", planId).get(),
          db.collection("reports").where("planId", "==", planId).get(),
          db.collection("reportTasks").where("planId", "==", planId).get(),
          db.collection("reportSaveds").where("planId", "==", planId).get(),
        ]);
      // Comments of the reports built from this plan.
      const reportCommentSnaps = await Promise.all(
        reportsSnap.docs.map((r) => db.collection("comments").where("_id", "==", r.id).get())
      );

      const ops = [{ type: "delete", ref: planSnap.ref }];
      [tasksSnap, commentsSnap, reportsSnap, reportTasksSnap, reportSavedsSnap, ...reportCommentSnaps]
        .forEach((snap) => snap.docs.forEach((d) => ops.push({ type: "delete", ref: d.ref })));

      await commitOperations(db, ops);
      await touchMeta(db, ["plans", "comments", "reports", "reportSaveds"]);

      const reportComments = reportCommentSnaps.reduce((n, snap) => n + snap.size, 0);
      return {
        success: true,
        deleted: {
          planTasks: tasksSnap.size,
          reports: reportsSnap.size,
          reportTasks: reportTasksSnap.size,
          reportSaveds: reportSavedsSnap.size,
          comments: commentsSnap.size + reportComments,
        },
        message: "Đã xóa kế hoạch thành công.",
      };
    }

    case "generateGoalSummaryAI": {
      const goal = payload?.goal;
      if (!goal) throw createApiError("invalid-argument", "Thiếu dữ liệu goal.");

      const domain = String(goal.domain || "").trim();
      const supportText = String(goal.supportText || "").trim();
      const teachingContent = String(goal.teachingContent || "").trim();
      const teacherBullets = Array.isArray(goal.teacherBullets)
        ? goal.teacherBullets.map((item) => String(item).trim()).filter(Boolean)
        : [];

      if (!domain || !supportText || !teachingContent || teacherBullets.length === 0) {
        throw createApiError(
          "invalid-argument",
          "Vui lòng nhập đầy đủ lĩnh vực, mức độ hỗ trợ, nội dung can thiệp và ít nhất 1 gạch đầu dòng."
        );
      }

      const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
      if (!geminiKey) {
        // Fallback lịch sự nếu chưa điền GEMINI_API_KEY trên Vercel
        return {
          success: true,
          ok: true,
          summary: fallbackGoalSummary({ domain, supportText, teachingContent, teacherBullets }),
          fallback: true,
        };
      }

      try {
        const { GoogleGenAI, Type } = require("@google/genai");
        const ai = new GoogleGenAI({ apiKey: geminiKey });

        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: buildGoalPrompt({ domain, supportText, teachingContent, teacherBullets }),
          config: {
            temperature: 0.35,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
              },
              required: ["summary"],
            },
          },
        });

        const parsed = JSON.parse(response.text || "{}");
        const summary = String(parsed.summary || "").trim();
        if (!summary) throw new Error("Empty AI summary");
        return { success: true, ok: true, summary };
      } catch (err) {
        // Gemini quota / network / bad JSON: never leave the teacher with nothing.
        console.warn("[generateGoalSummaryAI] Gemini failed, using fallback", err && err.message);
        return {
          success: true,
          ok: true,
          summary: fallbackGoalSummary({ domain, supportText, teachingContent, teacherBullets }),
          fallback: true,
        };
      }
    }

    case "createReportFromPlan": {
      const { childId, planId, addReports, isReportSaved } = payload || {};
      if (!childId || !planId || !Array.isArray(addReports) || addReports.length === 0) {
        throw createApiError("invalid-argument", "Dữ liệu báo cáo không hợp lệ.");
      }

      const [childSnap, planSnap] = await Promise.all([
        db.collection("children").doc(childId).get(),
        db.collection("plans").doc(planId).get(),
      ]);

      if (!childSnap.exists) throw createApiError("not-found", "Không tìm thấy trẻ.", 404);
      if (!planSnap.exists) throw createApiError("not-found", "Không tìm thấy kế hoạch.", 404);

      const child = childSnap.data();
      const plan = planSnap.data();
      const teacherIds = Array.isArray(child.teacherIds) ? child.teacherIds : [];
      const managerIds = Array.isArray(child.managerIds) ? child.managerIds : [];

      if (!isAdmin && !teacherIds.includes(uid)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền tạo báo cáo cho trẻ này.", 403);
      }

      if (plan.childId !== childId) {
        throw createApiError("invalid-argument", "Kế hoạch không thuộc về trẻ này.");
      }

      if (plan.status !== "approved") {
        throw createApiError("failed-precondition", "Chỉ được tạo báo cáo từ kế hoạch đã duyệt.");
      }

      const planTasksSnap = await db.collection("planTasks").where("planId", "==", planId).get();
      const planTaskById = new Map(planTasksSnap.docs.map((d) => [d.id, d.data()]));
      const rows = addReports
        .map((item) => ({ item, planTaskId: isReportSaved ? item.planTaskId : item.id }))
        .filter((r) => planTaskById.has(r.planTaskId));
      if (rows.length === 0) {
        throw createApiError("invalid-argument", "Không có mục tiêu hợp lệ thuộc kế hoạch này.");
      }

      // Drafts to clear: only this child's drafts for this plan.
      const savedSnaps = isReportSaved
        ? await getAllDocs(db, "reportSaveds", addReports.map((i) => i && i.id))
        : [];
      const savedToDelete = savedSnaps.filter(
        (d) => d.exists && d.data().childId === childId && d.data().planId === planId
      );

      const reportRef = db.collection("reports").doc();
      const ops = [
        {
          type: "set",
          ref: reportRef,
          data: {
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
            createAt: FieldValue.serverTimestamp(),
            updateAt: FieldValue.serverTimestamp(),
          },
        },
      ];

      for (const { item, planTaskId } of rows) {
        ops.push({
          type: "set",
          ref: db.collection("reportTasks").doc(),
          data: {
            reportId: reportRef.id,
            planId,
            targetId: planTaskById.get(planTaskId).targetId || item.targetId || "",
            ...pickSnapshot(planTaskById.get(planTaskId)),
            ...(normResultLevel(item.resultLevel) ? { resultLevel: normResultLevel(item.resultLevel) } : {}),
            childId,
            planTaskId,
            content: String(item.total ?? ""),
            isEdit: false,
            teacherIds,
            managerIds,
            authorId: uid,
            createAt: FieldValue.serverTimestamp(),
            updateAt: FieldValue.serverTimestamp(),
          },
        });
      }
      savedToDelete.forEach((d) => ops.push({ type: "delete", ref: d.ref }));

      await commitOperations(db, ops);
      await touchMeta(db, ["reports", "reportSaveds"]);

      return {
        success: true,
        reportId: reportRef.id,
        created: { reports: 1, reportTasks: rows.length },
        deleted: { reportSaveds: savedToDelete.length },
        message: "Tạo báo cáo thành công.",
      };
    }

    case "saveReportSaveds": {
      const { childId, planId, addReports, isReportSaved } = payload || {};
      if (!childId || !planId || !Array.isArray(addReports)) {
        throw createApiError("invalid-argument", "Dữ liệu lưu nháp không hợp lệ.");
      }

      const [childSnap, planSnap] = await Promise.all([
        db.collection("children").doc(childId).get(),
        db.collection("plans").doc(planId).get(),
      ]);
      if (!childSnap.exists) throw createApiError("not-found", "Không tìm thấy trẻ.", 404);
      if (!planSnap.exists) throw createApiError("not-found", "Không tìm thấy kế hoạch.", 404);
      const child = childSnap.data();
      const teacherIds = Array.isArray(child.teacherIds) ? child.teacherIds : [];

      if (!isAdmin && !teacherIds.includes(uid)) {
        throw createApiError("permission-denied", "Bạn không có quyền lưu nháp cho trẻ này.", 403);
      }
      if (planSnap.data().childId !== childId) {
        throw createApiError("invalid-argument", "Kế hoạch không thuộc về trẻ này.");
      }

      const oldSnaps = isReportSaved
        ? await getAllDocs(db, "reportSaveds", addReports.map((i) => i && i.id))
        : [];
      const deletableIds = new Set(
        oldSnaps.filter((d) => d.exists && d.data().childId === childId).map((d) => d.id)
      );

      const ops = [];
      const savedItems = [];
      let deletedCount = 0;
      for (const item of addReports) {
        if (isReportSaved && item.id && deletableIds.has(item.id)) {
          ops.push({ type: "delete", ref: db.collection("reportSaveds").doc(item.id) });
          deletedCount++;
        }
        const newRef = db.collection("reportSaveds").doc();
        const savedData = {
          childId,
          planId,
          planTaskId: item.planTaskId || item.id,
          targetId: item.targetId,
          content: item.content || "",
          intervention: item.intervention || "",
          total: item.total ?? "",
          ...(normResultLevel(item.resultLevel) ? { resultLevel: normResultLevel(item.resultLevel) } : {}),
          teacherIds,
          managerIds: Array.isArray(child.managerIds) ? child.managerIds : [],
          authorId: uid,
          createAt: FieldValue.serverTimestamp(),
          updateAt: FieldValue.serverTimestamp(),
        };
        ops.push({ type: "set", ref: newRef, data: savedData });
        savedItems.push({ ...savedData, id: newRef.id });
      }

      await commitOperations(db, ops);
      await touchMeta(db, ["reportSaveds"]);

      return {
        success: true,
        saved: { reportSaveds: savedItems.length },
        deleted: { reportSaveds: deletedCount },
        items: savedItems,
        message: "Đã lưu nháp báo cáo.",
      };
    }

    case "updateReportTasks": {
      const { reportId, tasks, reportTasks } = payload || {};
      const taskList = Array.isArray(tasks)
        ? tasks
        : Array.isArray(reportTasks)
          ? reportTasks
          : null;
      if (!reportId || !taskList) {
        throw createApiError("invalid-argument", "Dữ liệu cập nhật báo cáo không hợp lệ.");
      }

      const reportSnap = await db.collection("reports").doc(reportId).get();
      if (!reportSnap.exists) throw createApiError("not-found", "Không tìm thấy báo cáo.", 404);
      const report = reportSnap.data();

      if (!isAdmin && !(report.teacherIds || []).includes(uid)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền sửa báo cáo này.", 403);
      }

      if (!isAdmin && report.status !== "pending") {
        throw createApiError("failed-precondition", "Báo cáo đã duyệt, không thể chỉnh sửa.");
      }

      const ops = [
        {
          type: "update",
          ref: reportSnap.ref,
          data: {
            updateById: uid,
            updateAt: FieldValue.serverTimestamp(),
          },
        },
      ];

      const ownTasksSnap = await db.collection("reportTasks").where("reportId", "==", reportId).get();
      const ownIds = new Set(ownTasksSnap.docs.map((d) => d.id));

      let updatedCount = 0;
      for (const t of taskList) {
        if (!t || !t.id || !ownIds.has(t.id)) continue;
        ops.push({
          type: "update",
          ref: db.collection("reportTasks").doc(t.id),
          data: {
            content: String(t.content ?? ""),
            ...(normResultLevel(t.resultLevel) ? { resultLevel: normResultLevel(t.resultLevel) } : {}),
            isEdit: true,
            updateAt: FieldValue.serverTimestamp(),
          },
        });
        updatedCount++;
      }

      await commitOperations(db, ops);
      await touchMeta(db, ["reports"]);

      return { success: true, updatedCount, message: "Cập nhật báo cáo thành công." };
    }

    case "deleteReport": {
      const { reportId } = payload || {};
      if (!reportId) throw createApiError("invalid-argument", "Thiếu reportId.");

      const reportSnap = await db.collection("reports").doc(reportId).get();
      if (!reportSnap.exists) throw createApiError("not-found", "Không tìm thấy báo cáo.", 404);

      const report = reportSnap.data();
      const canDelete =
        isAdmin ||
        (report.teacherIds || []).includes(uid) ||
        report.authorId === uid;

      if (!canDelete) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền xóa báo cáo này.", 403);
      }
      if (!isAdmin && report.status !== "pending") {
        throw createApiError("failed-precondition", "Chỉ được xóa báo cáo đang chờ duyệt.");
      }

      const [tasksSnap, commentsSnap] = await Promise.all([
        db.collection("reportTasks").where("reportId", "==", reportId).get(),
        db.collection("comments").where("_id", "==", reportId).get(),
      ]);

      const ops = [{ type: "delete", ref: reportSnap.ref }];
      tasksSnap.docs.forEach((d) => ops.push({ type: "delete", ref: d.ref }));
      commentsSnap.docs.forEach((d) => ops.push({ type: "delete", ref: d.ref }));

      await commitOperations(db, ops);
      await touchMeta(db, ["reports", "comments"]);

      return {
        success: true,
        deletedCount: tasksSnap.size,
        deleted: { reports: 1, reportTasks: tasksSnap.size, comments: commentsSnap.size },
        message: "Đã xóa báo cáo thành công.",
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
      } = payload || {};

      if (!childId || !fullName) {
        throw createApiError("invalid-argument", "Dữ liệu cập nhật trẻ không hợp lệ.");
      }

      const childRef = db.collection("children").doc(childId);
      const childSnap = await childRef.get();
      if (!childSnap.exists) {
        throw createApiError("not-found", "Không tìm thấy trẻ.", 404);
      }

      if (isAdmin && status !== undefined && !CHILD_STATUSES.includes(status)) {
        throw createApiError("invalid-argument", "Trạng thái trẻ không hợp lệ.");
      }

      const child = childSnap.data();
      const oldTeacherIds = Array.isArray(child.teacherIds) ? child.teacherIds : [];
      const oldManagerIds = Array.isArray(child.managerIds) ? child.managerIds : [];
      const isAssignedTeacher = oldTeacherIds.includes(uid);

      if (!isAdmin && !isAssignedTeacher) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền cập nhật thông tin trẻ này.", 403);
      }

      const normalize = (arr) => Array.from(new Set(arr)).sort();
      const oldSorted = normalize(oldTeacherIds);
      const newSorted = isAdmin && Array.isArray(teacherIds) ? normalize(teacherIds) : oldSorted;
      const oldManagers = normalize(oldManagerIds);
      const newManagers = isAdmin && Array.isArray(managerIds) ? normalize(managerIds) : oldManagers;

      const isTeacherChanged =
        isAdmin &&
        (oldSorted.length !== newSorted.length ||
          oldSorted.some((id, i) => id !== newSorted[i]) ||
          oldManagers.length !== newManagers.length ||
          oldManagers.some((id, i) => id !== newManagers[i]));

      const updateData = {
        fullName: String(fullName).trim(),
        avatar: avatar !== undefined ? avatar : child.avatar || "",
        status: isAdmin ? status || child.status || "studying" : child.status || "studying",
        shortName: shortName !== undefined ? shortName : child.shortName || "",
        birth: birth !== undefined ? birth : child.birth || "",
        gender: gender !== undefined ? gender : child.gender || "",
        parentName: parentName !== undefined ? parentName : child.parentName || "",
        parentPhone: parentPhone !== undefined ? parentPhone : child.parentPhone || "",
        address: address !== undefined ? address : child.address || "",
        note: note !== undefined ? note : child.note || "",
        teacherIds: newSorted,
        managerIds: newManagers,
        updateAt: FieldValue.serverTimestamp(),
        updateById: uid,
      };

      const ops = [{ type: "update", ref: childRef, data: updateData }];
      const metaList = ["children"];

      if (isTeacherChanged) {
        const cols = [
          "carts",
          "plans",
          "planTasks",
          "reports",
          "reportTasks",
          "reportSaveds",
          "comments",
        ];
        const snaps = await Promise.all(
          cols.map((col) => db.collection(col).where("childId", "==", childId).get())
        );
        snaps.forEach((snap, idx) => {
          if (!snap.empty) {
            metaList.push(cols[idx]);
            snap.docs.forEach((d) => {
              ops.push({
                type: "update",
                ref: d.ref,
                data: {
                  teacherIds: newSorted,
                  managerIds: newManagers,
                  updateAt: FieldValue.serverTimestamp(),
                },
              });
            });
          }
        });
      }

      await commitOperations(db, ops);
      await touchMeta(db, metaList);

      return { ok: true, success: true, childId, teacherChanged: isTeacherChanged, updatedCount: ops.length };
    }

    case "deleteChildDeep": {
      if (!isAdmin) {
        throw createApiError("permission-denied", "Chỉ admin mới được xóa trẻ.", 403);
      }
      const { childId } = payload || {};
      if (!childId) throw createApiError("invalid-argument", "Thiếu childId.");

      const childRef = db.collection("children").doc(childId);
      const cols = [
        "carts",
        "plans",
        "planTasks",
        "reports",
        "reportTasks",
        "reportSaveds",
        "comments",
      ];
      const snaps = await Promise.all(
        cols.map((col) => db.collection(col).where("childId", "==", childId).get())
      );

      const ops = [{ type: "delete", ref: childRef }];
      snaps.forEach((snap) => snap.docs.forEach((d) => ops.push({ type: "delete", ref: d.ref })));

      // Parent portal data of the child (no Meta: only read through /api/fn).
      const parentCols = ["parentAccounts", "parentMessages", "homeworks", "childMedia"];
      const parentSnaps = await Promise.all(
        parentCols.map((col) => db.collection(col).where("childId", "==", childId).get())
      );
      parentSnaps.forEach((snap) => snap.docs.forEach((d) => ops.push({ type: "delete", ref: d.ref })));
      const announcementSnap = await db.collection("announcements").where("childIds", "array-contains", childId).get();
      announcementSnap.docs.forEach((d) =>
        ops.push({ type: "update", ref: d.ref, data: { childIds: FieldValue.arrayRemove(childId) } })
      );

      await commitOperations(db, ops);
      await touchMeta(db, ["children", ...cols]);
      // Remove the parent logins too (best effort: the profile doc is gone anyway).
      await Promise.all(
        parentSnaps[0].docs.map((d) =>
          auth.deleteUser(d.id).catch((err) => console.warn("[deleteChildDeep] parent login", err.code || err))
        )
      );

      const deleted = {};
      cols.forEach((col, i) => {
        deleted[col] = snaps[i].size;
      });
      parentCols.forEach((col, i) => {
        deleted[col] = parentSnaps[i].size;
      });
      return { success: true, ok: true, childId, deletedChildId: childId, deleted };
    }

    case "deleteTeacherDeep": {
      if (!isAdmin) {
        throw createApiError("permission-denied", "Chỉ admin mới được xóa giáo viên.", 403);
      }
      const { teacherId } = payload || {};
      if (!teacherId) throw createApiError("invalid-argument", "Thiếu teacherId.");
      if (teacherId === uid) {
        throw createApiError("failed-precondition", "Không thể tự xóa tài khoản đang đăng nhập.");
      }

      try {
        await auth.deleteUser(teacherId);
      } catch (err) {
        if (err.code !== "auth/user-not-found") {
          throw createApiError("internal", err.message || "Không thể xóa Auth giáo viên.", 500);
        }
      }

      const ops = [{ type: "delete", ref: db.collection("users").doc(teacherId) }];
      const cols = [
        "children",
        "carts",
        "plans",
        "planTasks",
        "reports",
        "reportTasks",
        "reportSaveds",
        "comments",
      ];

      const colSnaps = await Promise.all(
        cols.map((col) =>
          Promise.all([
            db.collection(col).where("teacherIds", "array-contains", teacherId).get(),
            db.collection(col).where("managerIds", "array-contains", teacherId).get(),
          ])
        )
      );

      for (const [tSnap, mSnap] of colSnaps) {
        const docMap = new Map();
        tSnap.docs.forEach((d) => docMap.set(d.id, d));
        mSnap.docs.forEach((d) => docMap.set(d.id, d));

        docMap.forEach((d) => {
          const data = d.data();
          ops.push({
            type: "update",
            ref: d.ref,
            data: {
              teacherIds: (data.teacherIds || []).filter((id) => id !== teacherId),
              managerIds: (data.managerIds || []).filter((id) => id !== teacherId),
              updateAt: FieldValue.serverTimestamp(),
            },
          });
        });
      }

      await commitOperations(db, ops);
      await touchMeta(db, ["users", ...cols]);

      return { success: true, ok: true, teacherId, deletedTeacherId: teacherId, updatedCount: ops.length - 1 };
    }

    // ------------------------------------------------------------ website
    case "saveSitePost": {
      requireContentEditor(currentUser);
      const p = payload || {};
      const built = buildSitePost(p);
      const posts = db.collection("posts");
      const ref = p.id ? posts.doc(String(p.id)) : posts.doc();
      const prevSnap = p.id ? await ref.get() : null;
      if (p.id && !prevSnap.exists) {
        throw createApiError("not-found", "Không tìm thấy bài viết (có thể đã bị xoá).", 404);
      }
      const prev = prevSnap && prevSnap.exists ? prevSnap.data() : null;

      // Unique slug: "abc", then "abc-2", "abc-3"...
      const base = built.baseSlug || ref.id;
      let slug = base;
      for (let i = 2; i < 60; i++) {
        const same = await posts.where("slug", "==", slug).limit(2).get();
        if (same.docs.every((d) => d.id === ref.id)) break;
        slug = `${base}-${i}`;
      }

      const now = FieldValue.serverTimestamp();
      const data = { ...built.fields, slug, updateAt: now, updateById: uid };
      if (!prev) {
        data.createAt = now;
        data.createdById = uid;
        data.authorId = uid;
        data.authorName = siteStr(currentUser.fullName, 120);
        data.publishedAt = null;
      }
      // publishedAt is set once, on the first publish, so editing an old post
      // does not push it back to the top of the blog.
      if (built.fields.status === "published" && !(prev && prev.publishedAt)) {
        data.publishedAt = now;
      }

      const batch = db.batch();
      batch.set(ref, data, { merge: true });
      batch.set(db.collection("postContents").doc(ref.id), { html: built.html, updateAt: now });
      await batch.commit();
      await touchMeta(db, ["posts"]);
      return { success: true, id: ref.id, slug };
    }

    case "deleteSitePost": {
      requireContentEditor(currentUser);
      const id = siteStr((payload || {}).id, 128);
      if (!id) throw createApiError("invalid-argument", "Thiếu id bài viết.");
      const batch = db.batch();
      batch.delete(db.collection("posts").doc(id));
      batch.delete(db.collection("postContents").doc(id));
      await batch.commit();
      await touchMeta(db, ["posts"]);
      return { success: true, id };
    }

    case "saveSiteHome": {
      requireContentEditor(currentUser);
      const content = cleanSiteHome((payload || {}).content);
      if (JSON.stringify(content).length > 200000) {
        throw createApiError("invalid-argument", "Nội dung trang chủ quá dài.");
      }
      await db.collection("site").doc("home").set({
        ...content,
        updateAt: FieldValue.serverTimestamp(),
        updateById: uid,
      });
      await touchMeta(db, ["site"]);
      return { success: true };
    }

    case "uploadSiteImage": {
      requireContentEditor(currentUser);
      const { imageBase64, name, width, height } = payload || {};
      if (typeof imageBase64 !== "string" || !/^data:image\/(webp|jpeg|png);base64,/.test(imageBase64)) {
        throw createApiError("invalid-argument", "Ảnh không hợp lệ (chỉ nhận WebP, JPEG, PNG đã nén).");
      }
      if (imageBase64.length > 5 * 1024 * 1024) {
        throw createApiError("invalid-argument", "Ảnh sau khi nén vẫn lớn hơn 4MB.");
      }
      configureCloudinary();
      const up = await cloudinary.uploader.upload(imageBase64, {
        folder: "TrungTamDemo/site",
        resource_type: "image",
      });
      const ref = db.collection("media").doc();
      const item = {
        url: up.secure_url,
        publicId: up.public_id,
        name: siteStr(name, 160),
        width: Number(up.width || width) || 0,
        height: Number(up.height || height) || 0,
        bytes: Number(up.bytes) || 0,
      };
      await ref.set({ ...item, createAt: FieldValue.serverTimestamp(), createdById: uid });
      await touchMeta(db, ["media"]);
      return { success: true, id: ref.id, ...item, createAt: Date.now() };
    }

    case "deleteSiteImage": {
      requireContentEditor(currentUser);
      const id = siteStr((payload || {}).id, 128);
      const ref = db.collection("media").doc(id);
      const snap = id ? await ref.get() : null;
      if (!snap || !snap.exists) throw createApiError("not-found", "Không tìm thấy ảnh.", 404);
      const { publicId } = snap.data();
      if (publicId) {
        configureCloudinary();
        // "not found" on Cloudinary is fine: the library entry still goes.
        await cloudinary.uploader.destroy(publicId, { invalidate: true }).catch((e) => {
          console.warn("[deleteSiteImage] cloudinary", e && e.message);
        });
      }
      await ref.delete();
      await touchMeta(db, ["media"]);
      return { success: true, id };
    }

    case "setContentEditor": {
      if (!isAdmin) throw createApiError("permission-denied", "Chỉ admin được cấp quyền biên tập.", 403);
      const { userId, value } = payload || {};
      const ref = db.collection("users").doc(siteStr(userId, 128));
      const snap = await ref.get();
      if (!snap.exists) throw createApiError("not-found", "Không tìm thấy nhân viên.", 404);
      await ref.update({
        contentEditor: value === true,
        updateAt: FieldValue.serverTimestamp(),
        updateById: uid,
      });
      await touchMeta(db, ["users"]);
      return { success: true, userId: ref.id, contentEditor: value === true };
    }

    case "uploadTeacherAvatar": {
      const { teacherId, imageBase64 } = payload || {};
      if (!teacherId || !imageBase64) {
        throw createApiError("invalid-argument", "Thiếu teacherId hoặc imageBase64.");
      }

      if (!isAdmin && teacherId !== uid) {
        throw createApiError("permission-denied", "Bạn chỉ được đổi ảnh của chính mình.", 403);
      }

      configureCloudinary();
      const uploadRes = await cloudinary.uploader.upload(imageBase64, {
        folder: "TrungTamDemo/avatars/teacher",
        public_id: teacherId,
        overwrite: true,
        resource_type: "image",
        invalidate: true,
      });

      await db.collection("users").doc(teacherId).update({
        avatar: uploadRes.secure_url,
        updateById: uid,
        updateAt: FieldValue.serverTimestamp(),
      });
      await touchMeta(db, ["users"]);

      return { success: true, teacherId, avatar: uploadRes.secure_url };
    }

    case "uploadChildAvatar": {
      const { childId, imageBase64 } = payload || {};
      if (!childId || !imageBase64) {
        throw createApiError("invalid-argument", "Thiếu childId hoặc imageBase64.");
      }

      const childRef = db.collection("children").doc(childId);
      const childSnap = await childRef.get();
      if (!childSnap.exists) throw createApiError("not-found", "Không tìm thấy trẻ.", 404);

      const child = childSnap.data();
      const isAssignedTeacher =
        Array.isArray(child.teacherIds) && child.teacherIds.includes(uid);

      if (!isAdmin && !isAssignedTeacher) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách mới có quyền thay ảnh của trẻ này.", 403);
      }

      configureCloudinary();
      const uploadRes = await cloudinary.uploader.upload(imageBase64, {
        folder: "TrungTamDemo/avatars/children",
        public_id: childId,
        overwrite: true,
        resource_type: "image",
        invalidate: true,
      });

      await childRef.update({
        avatar: uploadRes.secure_url,
        updateById: uid,
        updateAt: FieldValue.serverTimestamp(),
      });
      await touchMeta(db, ["children"]);

      return { success: true, childId, avatar: uploadRes.secure_url };
    }

    // ------------------------------------------------------------ parent portal (staff side)

    case "parentHubGet": {
      const child = await loadChildOrThrow(db, (payload || {}).childId);
      if (!canSeeChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Bạn không phụ trách bé này.", 403);
      }
      const [accDoc, homeworks, messages] = await Promise.all([
        findParentAccount(db, child.id),
        listChildHomeworks(db, child.id),
        listChildMessages(db, child.id),
      ]);
      return {
        success: true,
        account: accDoc ? shapeParentAccount(accDoc.id, accDoc.data()) : null,
        homeworks,
        messages,
        canManageAccount: isAdmin,
        canEditHomework: canTeachChildDoc(currentUser, child),
      };
    }

    case "parentAccountSave": {
      if (!isAdmin) throw createApiError("permission-denied", "Chỉ admin mới quản lý tài khoản phụ huynh.", 403);
      const p = payload || {};
      const child = await loadChildOrThrow(db, p.childId);
      const username = cleanText(p.username, 30).toLowerCase();
      const password = p.password == null ? "" : String(p.password);
      const displayName = cleanText(p.displayName, 120) || `Phụ huynh bé ${child.fullName || ""}`.trim();
      if (username && !PARENT_USERNAME_RE.test(username)) {
        throw createApiError(
          "invalid-argument",
          "Tên đăng nhập 3–30 ký tự, bắt đầu bằng chữ, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch.",
        );
      }
      if (password && password.length < 6) {
        throw createApiError("invalid-argument", "Mật khẩu phải có ít nhất 6 ký tự.");
      }
      const existing = await findParentAccount(db, child.id);
      const mapAuthError = (err) => {
        if (err.code === "auth/email-already-exists") {
          return createApiError("already-exists", "Tên đăng nhập này đã có người dùng. Hãy chọn tên khác.");
        }
        if (err.code === "auth/invalid-email") return createApiError("invalid-argument", "Tên đăng nhập không hợp lệ.");
        if (err.code === "auth/invalid-password") return createApiError("invalid-argument", "Mật khẩu không hợp lệ.");
        return err.code && String(err.code).startsWith("functions/")
          ? err
          : createApiError("internal", err.message || "Lưu tài khoản thất bại.", 500);
      };

      if (!existing) {
        if (!username || !password) {
          throw createApiError("invalid-argument", "Cần tên đăng nhập và mật khẩu để tạo tài khoản.");
        }
        let createdUid = null;
        try {
          const rec = await auth.createUser({ email: parentEmailOf(username), password, displayName });
          createdUid = rec.uid;
          await auth.setCustomUserClaims(rec.uid, { parent: true, childId: child.id });
          const data = {
            childId: child.id,
            username,
            displayName,
            createAt: FieldValue.serverTimestamp(),
            updateAt: FieldValue.serverTimestamp(),
            createById: uid,
            updateById: uid,
          };
          await db.collection("parentAccounts").doc(rec.uid).set(data);
          return {
            success: true,
            created: true,
            account: shapeParentAccount(rec.uid, { ...data, createAt: Date.now() }),
          };
        } catch (err) {
          if (createdUid) await auth.deleteUser(createdUid).catch(() => undefined);
          throw mapAuthError(err);
        }
      }

      const acc = existing.data();
      const authUpdate = {};
      const docUpdate = { updateAt: FieldValue.serverTimestamp(), updateById: uid, displayName };
      if (username && username !== acc.username) {
        authUpdate.email = parentEmailOf(username);
        docUpdate.username = username;
      }
      if (password) authUpdate.password = password;
      if (displayName !== acc.displayName) authUpdate.displayName = displayName;
      try {
        if (Object.keys(authUpdate).length) await auth.updateUser(existing.id, authUpdate);
      } catch (err) {
        throw mapAuthError(err);
      }
      await existing.ref.update(docUpdate);
      return {
        success: true,
        created: false,
        passwordChanged: Boolean(password),
        account: shapeParentAccount(existing.id, { ...acc, ...docUpdate }),
      };
    }

    case "parentAccountDelete": {
      if (!isAdmin) throw createApiError("permission-denied", "Chỉ admin mới quản lý tài khoản phụ huynh.", 403);
      const child = await loadChildOrThrow(db, (payload || {}).childId);
      const existing = await findParentAccount(db, child.id);
      if (!existing) return { success: true, deleted: { parentAccounts: 0 } };
      await auth.deleteUser(existing.id).catch((err) => {
        if (err.code !== "auth/user-not-found") throw err;
      });
      await existing.ref.delete();
      return { success: true, deleted: { parentAccounts: 1 } };
    }

    case "parentMessageSend": {
      const p = payload || {};
      const child = await loadChildOrThrow(db, p.childId);
      if (!canSeeChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Bạn không phụ trách bé này.", 403);
      }
      const text = cleanText(p.text, 2000);
      if (!text) throw createApiError("invalid-argument", "Tin nhắn đang trống.");
      const ref = await checkMessageRef(db, child.id, p.refType, p.refId, false);
      const docRef = db.collection("parentMessages").doc();
      const data = {
        childId: child.id,
        fromParent: false,
        authorId: uid,
        authorName: currentUser.fullName || "Giáo viên",
        text,
        ...ref,
        createAt: FieldValue.serverTimestamp(),
      };
      await docRef.set(data);
      return { success: true, message: shapeMessage(docRef.id, { ...data, createAt: Date.now() }) };
    }

    case "homeworkSave": {
      const p = payload || {};
      const child = await loadChildOrThrow(db, p.childId);
      if (!canTeachChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được giao bài tập.", 403);
      }
      const title = cleanText(p.title, 200);
      if (!title) throw createApiError("invalid-argument", "Bài tập cần có tiêu đề.");
      const fields = {
        title,
        description: cleanText(p.description, 4000),
        videoUrl: cleanLink(p.videoUrl),
        dueDate: cleanDay(p.dueDate),
        updateAt: FieldValue.serverTimestamp(),
        updateById: uid,
      };
      if (p.videoUrl && !fields.videoUrl) {
        throw createApiError("invalid-argument", "Link video phải bắt đầu bằng http:// hoặc https://");
      }
      if (p.id) {
        const ref = db.collection("homeworks").doc(String(p.id));
        const snap = await ref.get();
        if (!snap.exists || snap.data().childId !== child.id) {
          throw createApiError("not-found", "Không tìm thấy bài tập của bé.", 404);
        }
        await ref.update(fields);
        return { success: true, homework: shapeHomework(snap.id, { ...snap.data(), ...fields, updateAt: Date.now() }) };
      }
      const ref = db.collection("homeworks").doc();
      const data = {
        ...fields,
        childId: child.id,
        authorId: uid,
        authorName: currentUser.fullName || "",
        doneAt: null,
        parentNote: "",
        createAt: FieldValue.serverTimestamp(),
      };
      await ref.set(data);
      return { success: true, homework: shapeHomework(ref.id, { ...data, createAt: Date.now(), updateAt: Date.now() }) };
    }

    case "homeworkDelete": {
      const ref = db.collection("homeworks").doc(String((payload || {}).id || ""));
      const snap = await ref.get();
      if (!snap.exists) return { success: true, deleted: { homeworks: 0 } };
      const child = await loadChildOrThrow(db, snap.data().childId);
      if (!canTeachChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được xoá bài tập.", 403);
      }
      await ref.delete();
      return { success: true, deleted: { homeworks: 1 } };
    }

    case "announcementList": {
      if (!isAdmin) throw createApiError("permission-denied", "Chỉ admin quản lý thông báo.", 403);
      const snap = await db.collection("announcements").get();
      return {
        success: true,
        announcements: snap.docs.map((d) => shapeAnnouncement(d.id, d.data(), true)).sort(byAnnouncement),
      };
    }

    case "announcementSave": {
      if (!isAdmin) throw createApiError("permission-denied", "Chỉ admin quản lý thông báo.", 403);
      const p = payload || {};
      const title = cleanText(p.title, 200);
      if (!title) throw createApiError("invalid-argument", "Thông báo cần có tiêu đề.");
      const audience = p.audience === "children" ? "children" : "all";
      const childIds =
        audience === "children"
          ? Array.from(new Set((Array.isArray(p.childIds) ? p.childIds : []).filter((x) => typeof x === "string" && x))).slice(0, 300)
          : [];
      if (audience === "children" && !childIds.length) {
        throw createApiError("invalid-argument", "Hãy chọn ít nhất một bé nhận thông báo.");
      }
      if (childIds.length) {
        const snaps = await getAllDocs(db, "children", childIds);
        if (snaps.some((d) => !d.exists)) throw createApiError("invalid-argument", "Có bé không còn trong hệ thống.");
      }
      const fields = {
        title,
        body: cleanText(p.body, 5000),
        audience,
        childIds,
        pinned: p.pinned === true,
        updateAt: FieldValue.serverTimestamp(),
        updateById: uid,
      };
      if (p.id) {
        const ref = db.collection("announcements").doc(String(p.id));
        const snap = await ref.get();
        if (!snap.exists) throw createApiError("not-found", "Không tìm thấy thông báo.", 404);
        await ref.update(fields);
        return { success: true, announcement: shapeAnnouncement(snap.id, { ...snap.data(), ...fields }, true) };
      }
      const ref = db.collection("announcements").doc();
      const data = {
        ...fields,
        authorId: uid,
        authorName: currentUser.fullName || "",
        createAt: FieldValue.serverTimestamp(),
      };
      await ref.set(data);
      return { success: true, announcement: shapeAnnouncement(ref.id, { ...data, createAt: Date.now() }, true) };
    }

    case "announcementDelete": {
      if (!isAdmin) throw createApiError("permission-denied", "Chỉ admin quản lý thông báo.", 403);
      const ref = db.collection("announcements").doc(String((payload || {}).id || ""));
      const snap = await ref.get();
      if (snap.exists) await ref.delete();
      return { success: true, deleted: { announcements: snap.exists ? 1 : 0 } };
    }

    case "childMediaList": {
      const child = await loadChildOrThrow(db, (payload || {}).childId);
      if (!canSeeChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Bạn không phụ trách bé này.", 403);
      }
      const items = await listChildMedia(db, child.id);
      return {
        success: true,
        items,
        canEdit: canTeachChildDoc(currentUser, child),
        storageProvider: hasR2Config() ? "r2" : "cloudinary",
      };
    }

    case "childMediaSignUpload": {
      const p = payload || {};
      const child = await loadChildOrThrow(db, p.childId);
      if (!canTeachChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được tải ảnh/video.", 403);
      }
      const kind = p.kind === "video" ? "video" : "image";
      const maxBytes = kind === "video" ? 65 * 1024 * 1024 : 10 * 1024 * 1024;
      const bytes = Number(p.bytes) || 0;
      if (bytes > maxBytes) {
        throw createApiError(
          "invalid-argument",
          kind === "video" ? "Video tối đa 60 MB để tối ưu tốc độ tải và chi phí." : "Ảnh quá lớn (tối đa 10 MB).",
        );
      }

      if (hasR2Config()) {
        const rawExt = String(p.fileName || "")
          .split(".")
          .pop()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
          .slice(0, 6);
        const ext = rawExt || (kind === "video" ? "mp4" : "webp");
        const storageKey = `children/${child.id}/media/${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
        const uploadUrl = signR2Request({ method: "PUT", key: storageKey, presign: true, expiresIn: 900 });
        const publicBase = process.env.R2_PUBLIC_URL.trim().replace(/\/+$/, "");
        return {
          success: true,
          provider: "r2",
          method: "PUT",
          uploadUrl,
          publicUrl: `${publicBase}/${storageKey}`,
          storageKey,
        };
      }

      configureCloudinary();
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
      const apiKey = process.env.CLOUDINARY_API_KEY;
      const apiSecret = process.env.CLOUDINARY_API_SECRET;
      const timestamp = Math.floor(Date.now() / 1000);
      const folder = `TrungTamDemo/children/${child.id}/media`;
      const paramsToSign = { folder, timestamp };
      const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);
      return {
        success: true,
        provider: "cloudinary",
        method: "POST",
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${kind}/upload`,
        fields: {
          api_key: apiKey,
          timestamp: String(timestamp),
          signature,
          folder,
        },
      };
    }

    case "childMediaSave": {
      const p = payload || {};
      const child = await loadChildOrThrow(db, p.childId);
      if (!canTeachChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được lưu thư viện học tập.", 403);
      }
      const kind = ["image", "video", "youtube", "gdrive"].includes(p.kind) ? p.kind : "";
      if (!kind) throw createApiError("invalid-argument", "Loại nội dung không hợp lệ.");
      const source = p.source === "link" ? "link" : "upload";
      const provider = ["cloudinary", "r2", "youtube", "gdrive"].includes(p.provider)
        ? p.provider
        : source === "link"
          ? kind === "youtube"
            ? "youtube"
            : "gdrive"
          : "cloudinary";
      const rawUrl = cleanLink(p.rawUrl || p.url);
      if (!rawUrl) throw createApiError("invalid-argument", "Đường dẫn không hợp lệ (cần bắt đầu bằng http/https).");

      let url = rawUrl;
      let thumbUrl = cleanLink(p.thumbUrl || "");
      if (provider === "cloudinary") {
        const opt = optimizeCloudinaryMediaUrls(kind, rawUrl, p.publicId);
        url = opt.url;
        if (!thumbUrl) thumbUrl = opt.thumbUrl;
      }

      const today = new Date().toISOString().slice(0, 10);
      const fields = {
        kind,
        source,
        provider,
        url,
        rawUrl,
        thumbUrl,
        publicId: cleanText(p.publicId, 300),
        storageKey: cleanText(p.storageKey, 400),
        title: cleanText(p.title, 200),
        note: cleanText(p.note, 2000),
        date: cleanDay(p.date) || today,
        bytes: Math.max(0, Number(p.bytes) || 0),
        duration: Math.max(0, Number(p.duration) || 0),
        width: Math.max(0, Number(p.width) || 0),
        height: Math.max(0, Number(p.height) || 0),
        updateAt: FieldValue.serverTimestamp(),
        updateById: uid,
      };

      if (p.id) {
        const ref = db.collection("childMedia").doc(String(p.id));
        const snap = await ref.get();
        if (!snap.exists || snap.data().childId !== child.id) {
          throw createApiError("not-found", "Không tìm thấy mục trong thư viện của bé.", 404);
        }
        const editFields = {
          title: fields.title,
          note: fields.note,
          date: fields.date,
          updateAt: fields.updateAt,
          updateById: uid,
        };
        await ref.update(editFields);
        return {
          success: true,
          item: shapeChildMedia(snap.id, { ...snap.data(), ...editFields, updateAt: Date.now() }),
        };
      }

      const ref = db.collection("childMedia").doc();
      const data = {
        ...fields,
        childId: child.id,
        authorId: uid,
        authorName: currentUser.fullName || "Giáo viên",
        createAt: FieldValue.serverTimestamp(),
      };
      await ref.set(data);
      return {
        success: true,
        item: shapeChildMedia(ref.id, { ...data, createAt: Date.now(), updateAt: Date.now() }),
      };
    }

    case "childMediaDelete": {
      const ref = db.collection("childMedia").doc(String((payload || {}).id || ""));
      const snap = await ref.get();
      if (!snap.exists) return { success: true, deleted: { childMedia: 0 } };
      const d = snap.data();
      const child = await loadChildOrThrow(db, d.childId);
      if (!canTeachChildDoc(currentUser, child)) {
        throw createApiError("permission-denied", "Chỉ giáo viên phụ trách hoặc admin được xoá mục này.", 403);
      }
      if (d.provider === "cloudinary" && d.publicId) {
        configureCloudinary();
        await cloudinary.uploader
          .destroy(d.publicId, { resource_type: d.kind === "video" ? "video" : "image", invalidate: true })
          .catch((e) => console.warn("[childMediaDelete] cloudinary", e && e.message));
      } else if (d.provider === "r2" && d.storageKey) {
        await deleteR2Object(d.storageKey);
      }
      await ref.delete();
      return { success: true, deleted: { childMedia: 1 } };
    }

    default:
      throw createApiError("unimplemented", `Chức năng "${name}" chưa được hỗ trợ.`, 404);
  }
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ code: "functions/invalid-argument", message: "Method Not Allowed" });
    return;
  }

  try {
    const app = getAdminApp();
    const auth = app.auth();
    const db = app.firestore();

    const authHeader = req.headers.authorization || "";
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    if (!match) {
      throw createApiError("unauthenticated", "Bạn chưa đăng nhập.", 401);
    }

    const decoded = await auth.verifyIdToken(match[1]);
    const uid = decoded.uid;

    const userSnap = await db.collection("users").doc(uid).get();
    if (!userSnap.exists) {
      // Parent accounts live in parentAccounts and only reach the parent actions.
      const parentSnap = await db.collection("parentAccounts").doc(uid).get();
      if (!parentSnap.exists) {
        throw createApiError("permission-denied", "Tài khoản chưa được cấp quyền.", 403);
      }
      const { name: parentFn, data: parentData } = req.body || {};
      const parentResult = await handleParentFunction(parentFn, parentData, {
        db,
        account: { uid, ...parentSnap.data() },
      });
      res.status(200).json({ data: parentResult });
      return;
    }

    const currentUser = { id: userSnap.id, ...userSnap.data() };
    const isAdmin = currentUser.role === "admin";

    const { name, data } = req.body || {};
    if (!name) {
      throw createApiError("invalid-argument", "Thiếu tên hàm cần gọi.");
    }

    const result = await handleFunction(name, data, {
      db,
      auth,
      uid,
      currentUser,
      isAdmin,
    });

    res.status(200).json({ data: result });
  } catch (err) {
    console.error("[/api/fn error]", err);
    const status = err.status || (err.code === "auth/id-token-expired" ? 401 : 500);
    res.status(status).json({
      code: err.code || "functions/internal",
      message: err.message || "Có lỗi xảy ra phía máy chủ.",
    });
  }
};

module.exports.config = {
  api: {
    bodyParser: {
      sizeLimit: "6mb",
    },
  },
};
