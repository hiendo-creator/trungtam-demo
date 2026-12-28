import { useEffect, useMemo, useState } from "react";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import { clearSiteCache, fetchHome, saveHome } from "../../site/siteApi";
import { SiteHome } from "../../site/siteTypes";
import { youtubeId, youtubeThumb } from "../../site/siteUtils";
import { AreaField, ImageField, LinesField, ListEditor, TextField } from "./homeFields";
import { MediaPickerModal } from "./MediaLibrary";

// Editor for site/home. Every block of the public homepage is here; empty
// testimonials / videos / contact sections stay hidden on the site.

const SECTIONS: { id: string; label: string }[] = [
  { id: "sa-h-hero", label: "Phần mở đầu" },
  { id: "sa-h-stats", label: "Con số nổi bật" },
  { id: "sa-h-about", label: "Giới thiệu" },
  { id: "sa-h-programs", label: "Chương trình" },
  { id: "sa-h-steps", label: "Quy trình" },
  { id: "sa-h-team", label: "Đội ngũ" },
  { id: "sa-h-teacher-shares", label: "Chia sẻ giáo viên" },
  { id: "sa-h-parent-gallery", label: "Thư viện phụ huynh" },
  { id: "sa-h-testimonials", label: "Cảm nhận phụ huynh" },
  { id: "sa-h-videos", label: "Video kiến thức" },
  { id: "sa-h-contact", label: "Liên hệ" },
];

/** Drop blank lines/items before saving. */
function tidy(h: SiteHome): SiteHome {
  const lines = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);
  return {
    ...h,
    about: { ...h.about, points: lines(h.about.points) },
    team: h.team.map((m) => ({ ...m, credentials: lines(m.credentials) })),
    teacherShares: h.teacherShares.filter((t) => t.quote.trim() || t.author.trim()),
    parentGallery: {
      ...h.parentGallery,
      items: h.parentGallery.items.filter((x) => x.imageUrl.trim()),
    },
    videos: h.videos.filter((v) => v.url.trim()),
  };
}

function hasContact(h: SiteHome) {
  const c = h.contact;
  return Boolean(c.address || c.phone || c.zalo || c.email || c.facebook || c.youtube || c.tiktok || c.mapEmbedUrl);
}

export default function HomeEditor() {
  const [home, setHome] = useState<SiteHome | null>(null);
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const [pickFor, setPickFor] = useState<((url: string) => void) | null>(null);

  useEffect(() => {
    let alive = true;
    clearSiteCache();
    fetchHome()
      .then((h) => {
        if (!alive) return;
        setHome(h);
        setSaved(JSON.stringify(h));
      })
      .catch((err) => handleToastError(err?.message || "Không tải được nội dung trang chủ."));
    return () => {
      alive = false;
    };
  }, []);

  const dirty = useMemo(() => Boolean(home) && JSON.stringify(home) !== saved, [home, saved]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!home) return <div className="sa-loading">Đang tải nội dung trang chủ…</div>;

  const set = <K extends keyof SiteHome>(key: K, value: SiteHome[K]) => setHome({ ...home, [key]: value });
  const browse = (apply: (url: string) => void) => setPickFor(() => apply);

  const save = async () => {
    setSaving(true);
    try {
      const clean = tidy(home);
      await saveHome(clean);
      setHome(clean);
      setSaved(JSON.stringify(clean));
      handleToastSuccess("Đã lưu trang chủ");
    } catch (err: any) {
      handleToastError(err?.message || "Lưu trang chủ thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const hidden: Record<string, boolean> = {
    "sa-h-teacher-shares": home.teacherShares.filter((t) => t.quote.trim()).length === 0,
    "sa-h-parent-gallery": home.parentGallery.items.filter((i) => i.imageUrl.trim()).length === 0,
    "sa-h-testimonials": home.testimonials.filter((t) => t.quote.trim() || (t.imageUrl || "").trim()).length === 0,
    "sa-h-videos": home.videos.filter((v) => youtubeId(v.url)).length === 0,
    "sa-h-contact": !hasContact(home),
  };
  const HiddenBadge = ({ id }: { id: string }) =>
    hidden[id] ? <span className="sa-hidden-badge">Đang ẩn trên trang</span> : null;

  return (
    <div className="sa-home-grid">
      <nav className="sa-home-nav" aria-label="Các phần trang chủ">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`}>
            {s.label}
            {hidden[s.id] && <i className="bi bi-eye-slash" title="Đang ẩn trên trang" />}
          </a>
        ))}
      </nav>

      <div>
        <section className="sa-card sa-home-section" id="sa-h-hero">
          <h2 className="sa-card-title">Phần mở đầu</h2>
          <TextField label="Dòng nhỏ phía trên" value={home.hero.eyebrow} max={160} onChange={(v) => set("hero", { ...home.hero, eyebrow: v })} />
          <div className="sa-grid-2">
            <TextField label="Tiêu đề" value={home.hero.title} max={160} onChange={(v) => set("hero", { ...home.hero, title: v })} />
            <TextField
              label="Cụm từ nổi bật (cuối tiêu đề)"
              value={home.hero.highlight}
              max={80}
              help="Được tô màu và gạch chân."
              onChange={(v) => set("hero", { ...home.hero, highlight: v })}
            />
          </div>
          <AreaField label="Mô tả" value={home.hero.subtitle} max={500} onChange={(v) => set("hero", { ...home.hero, subtitle: v })} />
          <ImageField
            label="Ảnh lớn"
            value={home.hero.imageUrl}
            help="Để trống thì trang chủ dùng ảnh ghép đội ngũ giáo viên."
            onChange={(v) => set("hero", { ...home.hero, imageUrl: v })}
            onBrowse={() => browse((url) => set("hero", { ...home.hero, imageUrl: url }))}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-stats">
          <h2 className="sa-card-title">Con số nổi bật</h2>
          <div className="sa-note">Chỉ ghi số liệu đúng sự thật, có thể kiểm chứng.</div>
          <ListEditor
            items={home.stats}
            onChange={(v) => set("stats", v)}
            blank={() => ({ value: "", label: "" })}
            itemLabel={(s) => `${s.value} ${s.label}`.trim()}
            addLabel="Thêm con số"
            max={6}
            render={(s, up) => (
              <div className="sa-grid-2">
                <TextField label="Con số" value={s.value} max={30} onChange={(v) => up({ value: v })} />
                <TextField label="Mô tả" value={s.label} max={120} onChange={(v) => up({ label: v })} />
              </div>
            )}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-about">
          <h2 className="sa-card-title">Giới thiệu</h2>
          <TextField label="Tiêu đề" value={home.about.title} max={160} onChange={(v) => set("about", { ...home.about, title: v })} />
          <AreaField label="Nội dung" rows={5} value={home.about.body} max={1500} onChange={(v) => set("about", { ...home.about, body: v })} />
          <LinesField label="Các điểm nổi bật" value={home.about.points} onChange={(v) => set("about", { ...home.about, points: v })} />
          <ImageField
            label="Ảnh minh hoạ"
            value={home.about.imageUrl}
            onChange={(v) => set("about", { ...home.about, imageUrl: v })}
            onBrowse={() => browse((url) => set("about", { ...home.about, imageUrl: url }))}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-programs">
          <h2 className="sa-card-title">Chương trình</h2>
          <ListEditor
            items={home.programs}
            onChange={(v) => set("programs", v)}
            blank={() => ({ title: "", body: "", imageUrl: "" })}
            itemLabel={(p) => p.title}
            addLabel="Thêm chương trình"
            max={12}
            render={(p, up) => (
              <>
                <TextField label="Tên chương trình" value={p.title} max={120} onChange={(v) => up({ title: v })} />
                <AreaField label="Mô tả ngắn" value={p.body} max={500} onChange={(v) => up({ body: v })} />
                <ImageField label="Ảnh" value={p.imageUrl} onChange={(v) => up({ imageUrl: v })} onBrowse={() => browse((url) => up({ imageUrl: url }))} />
              </>
            )}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-steps">
          <h2 className="sa-card-title">Quy trình làm việc</h2>
          <ListEditor
            items={home.steps}
            onChange={(v) => set("steps", v)}
            blank={() => ({ title: "", body: "" })}
            itemLabel={(s) => s.title}
            addLabel="Thêm bước"
            max={8}
            render={(s, up) => (
              <>
                <TextField label="Tên bước" value={s.title} max={120} onChange={(v) => up({ title: v })} />
                <AreaField label="Mô tả" value={s.body} max={400} rows={2} onChange={(v) => up({ body: v })} />
              </>
            )}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-team">
          <h2 className="sa-card-title">Đội ngũ</h2>
          <ListEditor
            items={home.team}
            onChange={(v) => set("team", v)}
            blank={() => ({ name: "", title: "", photoUrl: "", years: "", credentials: [] })}
            itemLabel={(m) => m.name}
            addLabel="Thêm giáo viên"
            render={(m, up) => (
              <>
                <div className="sa-grid-2">
                  <TextField label="Họ và tên" value={m.name} max={120} onChange={(v) => up({ name: v })} />
                  <TextField label="Kinh nghiệm" value={m.years} max={60} placeholder="VD: 5 năm kinh nghiệm" onChange={(v) => up({ years: v })} />
                </div>
                <TextField label="Bằng cấp chính" value={m.title} max={200} onChange={(v) => up({ title: v })} />
                <ImageField
                  label="Ảnh chân dung (dọc 3:4)"
                  portrait
                  value={m.photoUrl}
                  onChange={(v) => up({ photoUrl: v })}
                  onBrowse={() => browse((url) => up({ photoUrl: url }))}
                />
                <LinesField label="Chứng chỉ, khoá học" rows={5} value={m.credentials} onChange={(v) => up({ credentials: v })} help="Mỗi dòng một chứng chỉ." />
              </>
            )}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-teacher-shares">
          <h2 className="sa-card-title">
            Chia sẻ của giáo viên <HiddenBadge id="sa-h-teacher-shares" />
          </h2>
          <div className="sa-note">
            Những câu chuyện nghề, tâm sự và kinh nghiệm đồng hành cùng trẻ từ đội ngũ giáo viên tại Trung tâm Demo.
          </div>
          <ListEditor
            items={home.teacherShares}
            onChange={(v) => set("teacherShares", v)}
            blank={() => ({ quote: "", author: "", role: "", photoUrl: "" })}
            itemLabel={(t) => t.author}
            addLabel="Thêm chia sẻ giáo viên"
            max={12}
            render={(t, up) => (
              <>
                <AreaField
                  label="Nội dung chia sẻ"
                  rows={4}
                  value={t.quote}
                  max={1200}
                  placeholder="Chia sẻ một kỷ niệm, cảm nhận hoặc lời nhắn gửi đến ba mẹ..."
                  onChange={(v) => up({ quote: v })}
                />
                <div className="sa-grid-2">
                  <TextField
                    label="Tên giáo viên"
                    value={t.author}
                    max={120}
                    placeholder="VD: Cô Nguyễn Yến Linh"
                    onChange={(v) => up({ author: v })}
                  />
                  <TextField
                    label="Vai trò / Chức danh"
                    value={t.role}
                    max={160}
                    placeholder="VD: Giáo viên can thiệp cá nhân"
                    onChange={(v) => up({ role: v })}
                  />
                </div>
                <ImageField
                  label="Ảnh giáo viên (tuỳ chọn)"
                  portrait
                  value={t.photoUrl}
                  onChange={(v) => up({ photoUrl: v })}
                  onBrowse={() => browse((url) => up({ photoUrl: url }))}
                />
              </>
            )}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-parent-gallery">
          <h2 className="sa-card-title">
            Thư viện chia sẻ từ phụ huynh <HiddenBadge id="sa-h-parent-gallery" />
          </h2>
          <div className="sa-note">
            Ảnh tin nhắn, bình luận chia sẻ thật từ phụ huynh (mọi ảnh tự động căn đều cùng một khung kích thước trên trang chủ).
          </div>
          <TextField
            label="Tiêu đề mục"
            value={home.parentGallery.title}
            max={180}
            onChange={(v) => set("parentGallery", { ...home.parentGallery, title: v })}
          />
          <AreaField
            label="Lời dẫn đầu mục"
            rows={5}
            value={home.parentGallery.intro}
            max={1800}
            help="Xuống dòng 2 lần để tách đoạn."
            onChange={(v) => set("parentGallery", { ...home.parentGallery, intro: v })}
          />
          <ListEditor
            items={home.parentGallery.items}
            onChange={(items) => set("parentGallery", { ...home.parentGallery, items })}
            blank={() => ({ imageUrl: "", caption: "" })}
            itemLabel={(item) => item.caption || "Ảnh chia sẻ"}
            addLabel="Thêm ảnh chia sẻ"
            max={30}
            render={(item, up) => (
              <>
                <ImageField
                  label="Ảnh chụp chia sẻ"
                  portrait
                  value={item.imageUrl}
                  onChange={(v) => up({ imageUrl: v })}
                  onBrowse={() => browse((url) => up({ imageUrl: url }))}
                />
                <TextField
                  label="Chú thích ngắn"
                  value={item.caption}
                  max={200}
                  placeholder="VD: Bé tự múc cơm ăn và nói câu dài hơn"
                  onChange={(v) => up({ caption: v })}
                />
              </>
            )}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-testimonials">
          <h2 className="sa-card-title">
            Cảm nhận phụ huynh <HiddenBadge id="sa-h-testimonials" />
          </h2>
          <div className="sa-note">
            Chỉ đăng lời chia sẻ thật của phụ huynh và khi đã được họ đồng ý. Không ghi tên đầy đủ của trẻ.
          </div>
          <ListEditor
            items={home.testimonials}
            onChange={(v) => set("testimonials", v)}
            blank={() => ({ quote: "", author: "", relation: "", imageUrl: "" })}
            itemLabel={(t) => t.author}
            addLabel="Thêm cảm nhận"
            max={12}
            render={(t, up) => (
              <>
                <AreaField label="Lời chia sẻ" value={t.quote} max={800} onChange={(v) => up({ quote: v })} />
                <div className="sa-grid-2">
                  <TextField label="Người chia sẻ" value={t.author} max={120} placeholder="VD: Chị Hoa" onChange={(v) => up({ author: v })} />
                  <TextField label="Mối quan hệ" value={t.relation} max={120} placeholder="VD: Mẹ bé An, 5 tuổi" onChange={(v) => up({ relation: v })} />
                </div>
                <ImageField
                  label="Ảnh chụp đính kèm (tuỳ chọn)"
                  portrait
                  value={t.imageUrl || ""}
                  help="Có thể đính kèm ảnh chụp tin nhắn hoặc bình luận từ phụ huynh."
                  onChange={(v) => up({ imageUrl: v })}
                  onBrowse={() => browse((url) => up({ imageUrl: url }))}
                />
              </>
            )}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-videos">
          <h2 className="sa-card-title">
            Video kiến thức <HiddenBadge id="sa-h-videos" />
          </h2>
          <p className="sa-hint" style={{ marginTop: -4 }}>
            Dán link YouTube. Video chỉ hiện ảnh xem trước, bấm vào mới phát, không lưu video trên máy chủ của trung tâm.
          </p>
          <ListEditor
            items={home.videos}
            onChange={(v) => set("videos", v)}
            blank={() => ({ url: "", title: "" })}
            itemLabel={(v) => v.title}
            addLabel="Thêm video"
            max={12}
            render={(v, up) => {
              const id = youtubeId(v.url);
              return (
                <div className="sa-row" style={{ alignItems: "flex-start" }}>
                  {id && <img className="sa-yt-thumb" src={youtubeThumb(id)} alt="" />}
                  <div className="sa-grow">
                    <TextField label="Link YouTube" value={v.url} max={300} placeholder="https://www.youtube.com/watch?v=…" onChange={(x) => up({ url: x })} />
                    {v.url.trim() && !id && <div className="sa-error" style={{ marginTop: -8, marginBottom: 8 }}>Link này không phải video YouTube hợp lệ.</div>}
                    <TextField label="Tiêu đề" value={v.title} max={160} onChange={(x) => up({ title: x })} />
                  </div>
                </div>
              );
            }}
          />
        </section>

        <section className="sa-card sa-home-section" id="sa-h-contact">
          <h2 className="sa-card-title">
            Liên hệ <HiddenBadge id="sa-h-contact" />
          </h2>
          <TextField label="Địa chỉ" value={home.contact.address} max={300} onChange={(v) => set("contact", { ...home.contact, address: v })} />
          <div className="sa-grid-2">
            <TextField label="Số điện thoại" value={home.contact.phone} max={40} onChange={(v) => set("contact", { ...home.contact, phone: v })} />
            <TextField
              label="Zalo"
              value={home.contact.zalo}
              max={200}
              help="Số điện thoại Zalo hoặc link zalo.me/…"
              onChange={(v) => set("contact", { ...home.contact, zalo: v })}
            />
            <TextField label="Email" type="email" value={home.contact.email} max={150} onChange={(v) => set("contact", { ...home.contact, email: v })} />
            <TextField label="Giờ làm việc" value={home.contact.hours} max={200} placeholder="VD: Thứ 2 – Thứ 7, 7:30 – 17:00" onChange={(v) => set("contact", { ...home.contact, hours: v })} />
            <TextField label="Facebook" value={home.contact.facebook} max={300} placeholder="https://facebook.com/…" onChange={(v) => set("contact", { ...home.contact, facebook: v })} />
            <TextField label="Kênh YouTube" value={home.contact.youtube} max={300} onChange={(v) => set("contact", { ...home.contact, youtube: v })} />
            <TextField label="TikTok" value={home.contact.tiktok} max={300} onChange={(v) => set("contact", { ...home.contact, tiktok: v })} />
          </div>
          <TextField
            label="Bản đồ Google Maps (link nhúng)"
            value={home.contact.mapEmbedUrl}
            max={2000}
            help="Google Maps → Chia sẻ → Nhúng bản đồ → copy link trong src"
            onChange={(v) => {
              // Accept the whole <iframe …> snippet too: keep only its src.
              const m = /src=["']([^"']+)["']/.exec(v);
              set("contact", { ...home.contact, mapEmbedUrl: m ? m[1] : v });
            }}
          />
        </section>

        <div className="sa-savebar">
          <span className="sa-hint">{dirty ? "Có thay đổi chưa lưu" : "Đã lưu tất cả thay đổi"}</span>
          <a className="sa-btn" href="/" target="_blank" rel="noreferrer">
            <i className="bi bi-eye" /> Xem trang chủ
          </a>
          <button type="button" className="sa-btn primary" onClick={save} disabled={saving || !dirty}>
            <i className="bi bi-check2" /> {saving ? "Đang lưu…" : "Lưu thay đổi"}
          </button>
        </div>
      </div>

      <MediaPickerModal
        show={Boolean(pickFor)}
        onClose={() => setPickFor(null)}
        onPick={(item) => pickFor && pickFor(item.url)}
      />
    </div>
  );
}
