import { db, functions } from "../firebase.config";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "../firebase/firestore";
import { httpsCallable } from "../firebase/functions";
import { mergeHome } from "./siteDefaults";
import { MediaItem, PostInput, PostMeta, SiteHome } from "./siteTypes";
import { toMs } from "./siteUtils";

// Reads are plain one-shot queries (no Meta cache: visitors are not signed in
// and cannot read Meta). A short in-memory cache keeps navigation between the
// homepage, the blog list and a post from re-reading the same documents.

const CACHE_MS = 30 * 1000;
const SITE_REV_KEY = "hv_site_cache_rev";
const memo = new Map<string, { at: number; value: any }>();
let memoRev = "";

function readSiteRev(): string {
  try {
    return localStorage.getItem(SITE_REV_KEY) || "";
  } catch {
    return "";
  }
}

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const curRev = readSiteRev();
  if (curRev && curRev !== memoRev) {
    memo.clear();
    memoRev = curRev;
  }
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
  const value = await load();
  memo.set(key, { at: Date.now(), value });
  return value;
}

export function clearSiteCache() {
  memo.clear();
  try {
    const rev = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    localStorage.setItem(SITE_REV_KEY, rev);
    memoRev = rev;
  } catch {
    /* ignore */
  }
}

export function toPostMeta(id: string, d: any): PostMeta {
  return {
    id,
    title: d.title || "",
    slug: d.slug || id,
    excerpt: d.excerpt || "",
    coverUrl: d.coverUrl || "",
    tags: Array.isArray(d.tags) ? d.tags : [],
    status: d.status === "published" ? "published" : "draft",
    featured: d.featured === true,
    seoTitle: d.seoTitle || "",
    seoDescription: d.seoDescription || "",
    readMinutes: Number(d.readMinutes) || 1,
    authorId: d.authorId || "",
    authorName: d.authorName || "",
    publishedAt: toMs(d.publishedAt),
    updateAt: toMs(d.updateAt),
    createAt: toMs(d.createAt),
  };
}

// ---------------------------------------------------------------- public reads

export function fetchHome(): Promise<SiteHome> {
  return cached("home", async () => {
    try {
      const snap = await getDoc(doc(db, "site", "home"));
      return mergeHome(snap.exists() ? snap.data() : null);
    } catch (err) {
      console.warn("[site] home fallback", err);
      return mergeHome(null);
    }
  });
}

/** Newest published posts. Needs the (status, publishedAt desc) index. */
export function fetchPublishedPosts(max = 60): Promise<PostMeta[]> {
  return cached(`posts:${max}`, async () => {
    const snap = await getDocs(
      query(
        collection(db, "posts"),
        where("status", "==", "published"),
        orderBy("publishedAt", "desc"),
        limit(max),
      ),
    );
    return snap.docs.map((d) => toPostMeta(d.id, d.data()));
  });
}

export function fetchPostBySlug(slug: string): Promise<PostMeta | null> {
  return cached(`slug:${slug}`, async () => {
    const snap = await getDocs(
      query(
        collection(db, "posts"),
        where("status", "==", "published"),
        where("slug", "==", slug),
        limit(1),
      ),
    );
    const first = snap.docs[0];
    return first ? toPostMeta(first.id, first.data()) : null;
  });
}

export async function fetchPostHtml(id: string): Promise<string> {
  return cached(`html:${id}`, async () => {
    const snap = await getDoc(doc(db, "postContents", id));
    return snap.exists() ? String(snap.data()?.html || "") : "";
  });
}

// ---------------------------------------------------------------- editor reads

export async function fetchAllPosts(): Promise<PostMeta[]> {
  const snap = await getDocs(collection(db, "posts"));
  return snap.docs
    .map((d) => toPostMeta(d.id, d.data()))
    .sort((a, b) => (b.updateAt || b.createAt) - (a.updateAt || a.createAt));
}

export async function fetchPostForEdit(id: string): Promise<{ meta: PostMeta; html: string } | null> {
  const [metaSnap, htmlSnap] = await Promise.all([
    getDoc(doc(db, "posts", id)),
    getDoc(doc(db, "postContents", id)),
  ]);
  if (!metaSnap.exists()) return null;
  return {
    meta: toPostMeta(id, metaSnap.data()),
    html: htmlSnap.exists() ? String(htmlSnap.data()?.html || "") : "",
  };
}

export async function fetchMedia(): Promise<MediaItem[]> {
  const snap = await getDocs(collection(db, "media"));
  return snap.docs
    .map((d) => {
      const v = d.data();
      return {
        id: d.id,
        url: v.url || "",
        publicId: v.publicId || "",
        name: v.name || "",
        width: Number(v.width) || 0,
        height: Number(v.height) || 0,
        bytes: Number(v.bytes) || 0,
        createAt: toMs(v.createAt),
      };
    })
    .sort((a, b) => b.createAt - a.createAt);
}

// ---------------------------------------------------------------- writes (/api/fn)

async function call<T>(name: string, data: any): Promise<T> {
  // Production returns { data: result }; localStore returns { data: result } too.
  const res = await httpsCallable<any, any>(functions, name)(data);
  return res.data as T;
}

export async function savePost(input: PostInput): Promise<{ id: string; slug: string }> {
  const out = await call<{ id: string; slug: string }>("saveSitePost", input);
  clearSiteCache();
  return out;
}

export async function deletePost(id: string): Promise<void> {
  await call("deleteSitePost", { id });
  clearSiteCache();
}

export async function saveHome(content: SiteHome): Promise<void> {
  await call("saveSiteHome", { content });
  clearSiteCache();
}

export async function uploadSiteImage(input: {
  imageBase64: string;
  name: string;
  width: number;
  height: number;
}): Promise<MediaItem> {
  return call<MediaItem>("uploadSiteImage", input);
}

export async function deleteSiteImage(id: string): Promise<void> {
  await call("deleteSiteImage", { id });
}

export async function setContentEditor(userId: string, value: boolean): Promise<void> {
  await call("setContentEditor", { userId, value });
}
