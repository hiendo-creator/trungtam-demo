/** GET /sitemap.xml: homepage, blog and every published post. */
const { getDb, originOf, esc } = require("./_site");

module.exports = async (req, res) => {
  const origin = originOf(req);
  const urls = [
    { loc: `${origin}/`, priority: "1.0" },
    { loc: `${origin}/gioi-thieu`, priority: "0.9" },
    { loc: `${origin}/blog`, priority: "0.8" },
  ];
  try {
    const snap = await getDb().collection("posts").where("status", "==", "published").get();
    snap.docs.forEach((d) => {
      const p = d.data();
      if (!p.slug) return;
      const at = p.updateAt && typeof p.updateAt.toDate === "function" ? p.updateAt.toDate() : null;
      urls.push({
        loc: `${origin}/blog/${encodeURIComponent(p.slug)}`,
        lastmod: at ? at.toISOString().slice(0, 10) : "",
        priority: "0.6",
      });
    });
  } catch (err) {
    console.error("[/api/sitemap]", err && err.message);
  }
  const body = urls
    .map(
      (u) =>
        `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}<priority>${u.priority}</priority></url>`,
    )
    .join("\n");
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
};
