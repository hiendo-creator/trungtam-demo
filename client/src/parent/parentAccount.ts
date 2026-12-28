/**
 * Parent accounts sign in with a username; Firebase Auth needs an email, so
 * the username maps to `<username>@phuhuynh.hvedu.local` (never emailed).
 * Keep PARENT_EMAIL_DOMAIN equal to the one in client/api/fn.js.
 */
export const PARENT_EMAIL_DOMAIN = "phuhuynh.trungtamdemo.local";
export const PARENT_USERNAME_RE = /^[a-z][a-z0-9._-]{2,29}$/;
export const PARENT_HOME = "/phu-huynh";

export const toParentEmail = (username: string) =>
  `${username.trim().toLowerCase()}@${PARENT_EMAIL_DOMAIN}`;

export const isParentEmail = (email?: string | null) =>
  Boolean(email && email.toLowerCase().endsWith(`@${PARENT_EMAIL_DOMAIN}`));

/** Login box: an email signs in staff, anything else is a parent username. */
export const loginIdToEmail = (id: string) => {
  const v = id.trim();
  return v.includes("@") ? v : toParentEmail(v);
};

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .trim();

/** "Nguyễn Gia Anh" -> "giaanh.nguyen" (admin can edit it). */
export const suggestParentUsername = (fullName: string) => {
  // "(Gold)", "(nhóm A)"... are labels, not part of the name.
  const words = strip((fullName || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ")).split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const family = words[0];
  // Keep it short to type: the last two given names ("Cao Nguyễn Phúc Nguyên" -> phucnguyen.cao).
  const given = words.slice(1).slice(-2).join("") || family;
  let name = words.length > 1 ? `${given}.${family}` : family;
  if (!/^[a-z]/.test(name)) name = `ph${name}`;
  return name.slice(0, 30);
};

/** Readable random password (no 0/O, 1/l/I). Call from event handlers only. */
export const generateParentPassword = (length = 8) => {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
};
