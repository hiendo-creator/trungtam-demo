/**
 * GET /blog/<slug> for link-preview bots only (Facebook, Zalo, Messenger...).
 * vercel.json routes a request here only when its User-Agent is one of those
 * crawlers, so people always get the normal app. Bots get a small page whose
 * Open Graph tags carry the post's title, description and cover.
 */
const { getDb, originOf, esc, shareImage } = require("./_site");

const SITE = "Trung tâm Demo";

module.exports = async (req, res) => {
  const origin = originOf(req);
  const slug = String((req.query && req.query.slug) || "").slice(0, 120);
  let title = `${SITE} | Góc kiến thức`;
  let description = "Chia sẻ từ giáo viên Trung tâm Hỗ trợ Phát triển Giáo dục Hòa nhập Demo.";
  let image = shareImage("", origin);
  let published = "";

  try {
    if (slug) {
      const snap = await getDb()
        .collection("posts")
        .where("status", "==", "published")
        .where("slug", "==", slug)
        .limit(1)
        .get();
      if (!snap.empty) {
        const p = snap.docs[0].data();
        title = p.seoTitle || p.title || title;
        description = p.seoDescription || p.excerpt || description;
        image = shareImage(p.coverUrl, origin);
        if (p.publishedAt && typeof p.publishedAt.toDate === "function") {
          published = p.publishedAt.toDate().toISOString();
        }
      }
    }
  } catch (err) {
    console.error("[/api/share]", err && err.message);
  }

  const url = `${origin}/blog/${encodeURIComponent(slug)}`;
  const html = `<!doctype html>
<html lang="vi"><head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${esc(url)}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="${esc(SITE)}" />
<meta property="og:locale" content="vi_VN" />
<meta property="og:url" content="${esc(url)}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${esc(image)}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
${published ? `<meta property="article:published_time" content="${esc(published)}" />` : ""}
<meta name="twitter:card" content="summary_large_image" />
</head><body>
<h1>${esc(title)}</h1>
<p>${esc(description)}</p>
<p><a href="${esc(url)}">Đọc bài viết</a></p>
</body></html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
  res.status(200).send(html);
};
