# 08 — Public Website (homepage + blog) and its content admin

Added 2026-12-15 by Claude Code (branch `claude/perf-bugfix`, not committed yet).
User decisions: content is managed by a new **"Biên tập nội dung"** permission (admin grants it);
"tag sale" meant **tags + SEO**; **no AI-generated images** (homepage uses the 7 real teacher photos
from the center + the existing field illustrations).

## 1. URLs

| URL | Who | What |
|---|---|---|
| `/` | everyone | Homepage (no splash, no sign-in). Signed-in staff see "Vào hệ thống". |
| `/blog`, `/blog?tag=…` | everyone | Post list: featured post, tag filter, search, "Xem thêm" (9 per page, newest 60 loaded). |
| `/blog/:slug` | everyone | Post: cover, tags, author, date, reading time, share (Facebook, copy link, native share → Zalo/Messenger), related posts, contact CTA. |
| `/app` | staff | **The staff app's home (was `/`)**. After login → `/app`. |
| `/app/noi-dung` | admin + content editors | "Quản lý trang web": tabs Bài viết · Trang chủ · Thư viện ảnh · Người biên tập (admin). |
| `/app/noi-dung/bai-viet/:id` | admin + content editors | Post editor (`moi` = new). |
| `/sitemap.xml` | bots | `api/sitemap.js` |

`App.tsx`: `isPublicPath()` (`/`, `/blog*`) renders those routes immediately, outside the splash/auth gate.
Unknown paths → `/`. Entry for editors: user menu → "Quản lý trang web" (also a "Quản lý trang" link in the public header).

## 2. Data (Firestore) — all writes through `/api/fn`

| Doc | Fields | Read rule |
|---|---|---|
| `posts/{id}` | `title, slug, excerpt, coverUrl, tags[], status ('draft'/'published'), featured, seoTitle, seoDescription, readMinutes, authorId, authorName, publishedAt (set once, on first publish), createAt, updateAt, createdById, updateById` | published → public; all → editors |
| `postContents/{id}` | `html, updateAt` (body kept apart so lists stay light) | editors, or when `posts/{id}` is published |
| `site/home` | the `SiteHome` shape (`src/site/siteTypes.ts`): hero, stats, about, programs, steps, team, testimonials, videos, contact | public |
| `media/{id}` | `url, publicId, name, width, height, bytes, createAt, createdById` (Cloudinary folder `HVEdu/site`) | editors |
| `users/{uid}.contentEditor` | `bool` | (users rules: allowed field, admin-only change) |

- Client `write: if false` on all four; `fn.js` checks the permission and calls `touchMeta(db, ["posts"|"site"|"media"|"users"])`.
- **New composite index**: `posts (status ASC, publishedAt DESC)` in `firestore.indexes.json` → deploy `firestore:indexes`.
- Public pages do not use the Meta cache (visitors cannot read `Meta`): one-shot reads + 5-minute in-memory cache (`siteApi.ts`), homepage copy also kept in `localStorage` (`hv_site_home_v1`) for instant repeat visits.
- Firestore cost per visit: homepage 1 read (`site/home`) + up to 60 (`posts` list, only when posts exist); post page +2. Fine for Spark (50k reads/day); lower `fetchPublishedPosts(60)` if traffic grows.
- Defaults: `src/site/siteDefaults.ts` (`DEFAULT_HOME`, `mergeHome`). Only real facts (Profile.docx, bank, workflow). Testimonials / videos / contact start **empty and their sections stay hidden** until filled — never invent them.

## 3. Backend actions (`client/api/fn.js` + mirror in `localStore.ts`)

| Action | Who | Notes |
|---|---|---|
| `saveSitePost` | editor | Validates (title required, html ≤ 600 KB, **no `data:` images**, ≤ 12 tags ≤ 40 chars), unique slug (`abc`, `abc-2`…), auto excerpt, `readMinutes`; writes `posts` + `postContents` in one batch. Returns `{ id, slug }`. |
| `deleteSitePost` | editor | Deletes both docs. |
| `saveSiteHome` | editor | `cleanSiteHome()` keeps exactly the homepage shape with length caps (≤ 200 KB). |
| `uploadSiteImage` | editor | Accepts only `data:image/(webp|jpeg|png)` ≤ ~4 MB (client compresses first) → Cloudinary `HVEdu/site` → `media` doc. Local mode stores the data URL. |
| `deleteSiteImage` | editor | Cloudinary `destroy` (errors ignored) + delete `media` doc. |
| `setContentEditor` | admin | Sets `users/{id}.contentEditor`. |

Permission helper: `canEditContent(user)` = `role === 'admin' || contentEditor === true` — client `src/site/permissions.ts`, server `canEditContent()` in fn.js, rules `isContentEditor()`.

## 4. Front-end files

- `src/site/` — shared: `siteTypes.ts`, `siteDefaults.ts`, `siteApi.ts` (reads + `/api/fn` writes), `siteUtils.ts` (slugify, `youtubeId`, `cdnImg` (Cloudinary `f_auto,q_auto,w_`), `compressImage` (≤1600 px WebP 0.8, JPEG fallback), `sanitizePostHtml` (DOMPurify; YouTube iframes → click-to-play placeholders; external links `target=_blank rel=noopener`; images lazy)), `permissions.ts`, `PostBody.tsx/.css` (article renderer + `YoutubeLite`).
- `src/site/public/` — `HomePage`, `BlogListPage`, `PostPage`, `PostCard`, `PublicLayout` (header, footer, floating Zalo/phone buttons, loads the Be Vietnam Pro font), `useSite.ts` (data hooks, `useReveal` scroll animations, `usePageMeta`), `public.css` (`pub-*`; animations respect `prefers-reduced-motion`).
- `src/screens/site-admin/` — `ContentAdminPage` (tabs, `SiteAdminTopbar`, `NoContentAccess`), `PostsTab`, `PostEditorPage` + `PostSidebar` + `EditorToolbar` (TipTap v3: headings, lists, quote, link, align, image from library or paste/drop (auto-compressed), YouTube, preview, Ctrl+S, local backup `hv_post_draft_<id>`, leave warning), `MediaLibrary` (+ `MediaPickerModal`, `compressAndUpload`), `HomeEditor` + `homeFields`, `EditorsTab`, `ConfirmDialog`, `siteAdmin.css` (`sa-*`).
- Static assets: `public/site/team-*.webp` (7 teacher portraits, 12–22 KB each, from the center's photo zip), `public/site/art-*.webp` (existing field illustrations).
- New deps: `@tiptap/*` v3 and `dompurify` (both only in lazy chunks; not in the main bundle).
- TipTap + React StrictMode: effects using the editor must check `editor.isDestroyed` (the first instance is destroyed by the dev double-mount).

## 5. Share previews and SEO

- `client/vercel.json`: `/blog/:slug` is rewritten to `/api/share?slug=` **only for link-preview bots** (User-Agent contains facebookexternalhit, Facebot, Zalo/zalo, Twitterbot, LinkedInBot, Slackbot, TelegramBot, Discordbot, WhatsApp, SkypeUriPreview). People and Googlebot always get the normal app. `api/share.js` returns a tiny page with Open Graph tags (title, description, Cloudinary 1200×630 cover).
- `/sitemap.xml` → `api/sitemap.js`. `api/_site.js` = shared admin init (files starting with `_` are not endpoints).
- `robots.txt` disallows `/app`, `/home/`, `/login`, `/register`, `/forgotpassword`. `index.html`: `lang="vi"`, theme colour `#0058B0`, default description + OG tags.
- Each public page sets `<title>` and the description meta (`usePageMeta`).

## 6. After deploy (tell the user)

1. In "Quản lý trang web → Trang chủ → Liên hệ": fill address, phone, Zalo, email, Facebook/YouTube, hours, Google Maps embed link. Until then the contact block says "đang được cập nhật" and no floating buttons show.
2. Check the default texts (programs, stats, steps) match what the center really offers; edit freely.
3. Admin grants "Biên tập nội dung" in the "Người biên tập" tab.
4. Share a post on Facebook / Zalo once to confirm the preview (Facebook Sharing Debugger can refresh it).
