/**
 * Shared helpers for the public-website functions (share.js, sitemap.js).
 * Files starting with "_" are not deployed as their own endpoints on Vercel.
 * Same credentials as fn.js (FIREBASE_SERVICE_ACCOUNT_JSON or the 3 split vars).
 */
const admin = require("firebase-admin");

function getDb() {
  if (admin.apps.length === 0) {
    let credential;
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim());
      if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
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
      throw new Error("Missing Firebase admin credentials");
    }
    admin.initializeApp({ credential });
  }
  return admin.firestore();
}

function originOf(req) {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  return `${proto}://${host}`;
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Cloudinary: a 1200x630 crop for share cards. Other URLs: made absolute. */
function shareImage(url, origin) {
  if (!url) return `${origin}/icons/HVEdu-icon-512x512.png`;
  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    return url.replace("/upload/", "/upload/f_jpg,q_auto,c_fill,g_auto,w_1200,h_630/");
  }
  return /^https?:\/\//.test(url) ? url : `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

module.exports = { getDb, originOf, esc, shareImage };
