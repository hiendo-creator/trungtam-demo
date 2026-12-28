import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import PublicLayout from "./PublicLayout";
import { telHref, usePageMeta, useSiteHome, zaloHref } from "./useSite";

const PILLARS = [
  {
    title: "Sứ mệnh",
    body: "Đồng hành cùng trẻ có nhu cầu đặc biệt và gia đình bằng lộ trình can thiệp cá nhân hóa khoa học, giúp con tự tin hòa nhập.",
  },
  {
    title: "Tầm nhìn",
    body: "Xây dựng môi trường giáo dục hòa nhập ấm áp, chuẩn mực chuyên môn — nơi mỗi bước tiến nhỏ của con đều được nâng niu.",
  },
  {
    title: "Giá trị cốt lõi",
    body: "Tận tâm, tôn trọng nhịp phát triển riêng của từng trẻ, minh bạch tiến bộ mỗi tháng và phối hợp chặt chẽ cùng cha mẹ.",
  },
];

const HIGHLIGHTS = [
  {
    title: "Ngân hàng mục tiêu chuẩn hóa",
    body: "15 lĩnh vực phát triển với hơn 500 mục tiêu chi tiết, hỗ trợ giáo viên xây dựng kế hoạch can thiệp cá nhân nhanh chóng và bài bản.",
    img: "/site/art-nhanthuc.webp",
  },
  {
    title: "Quy trình duyệt chuyên môn chặt chẽ",
    body: "Kế hoạch và báo cáo hằng tháng do giáo viên lập, quản lý chuyên môn góp ý và phê duyệt trước khi gửi đến gia đình.",
    img: "/site/art-giaotiep.webp",
  },
  {
    title: "Biểu đồ tiến bộ & Cổng phụ huynh",
    body: "Theo dõi tiến độ theo 5 mức hỗ trợ, trực quan hóa bằng biểu đồ radar theo tháng và kết nối phụ huynh qua tài khoản riêng cho từng bé.",
    img: "/site/art-kynangxahoi.webp",
  },
];

export default function AboutPage() {
  const home = useSiteHome();
  const location = useLocation();

  usePageMeta(
    "Giới thiệu | Trung tâm Hỗ trợ Phát triển Giáo dục Hòa nhập Demo",
    "Thông tin giới thiệu chung và mô hình vận hành hệ thống quản lý can thiệp cá nhân của Trung tâm Demo.",
  );

  useEffect(() => {
    if (location.hash) {
      const el = document.getElementById(location.hash.slice(1));
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.hash]);

  const c = home?.contact;
  const address = c?.address || "Đang cập nhật địa chỉ trung tâm";
  const phone = c?.phone || "";
  const email = c?.email || "admin@trungtamdemo.vn";
  const zalo = c?.zalo ? zaloHref(c.zalo) : "";

  return (
    <PublicLayout home={home}>
      <div className="pub-about-page">
        <section className="pub-about-hero">
          <div className="pub-container">
            <nav className="pub-crumb" aria-label="Đường dẫn">
              <Link to="/">Trang chủ</Link>
              <span aria-hidden="true">/</span>
              <span>Giới thiệu</span>
            </nav>

            <div className="pub-about-hero-grid">
              <div className="pub-about-hero-copy">
                <p className="pub-about-kicker">
                  Phiên bản dùng thử · Hệ thống Quản lý Giáo dục Hòa nhập
                </p>
                <h1>
                  Giới thiệu <span>Trung tâm Demo</span>
                </h1>
                <p className="pub-about-hero-lead">
                  <strong>Trung tâm Hỗ trợ Phát triển Giáo dục Hòa nhập Demo</strong> là môi trường dùng thử
                  trọn bộ quy trình quản lý can thiệp cá nhân 1:1 — từ chọn mục tiêu, lập và duyệt kế hoạch,
                  báo cáo tiến bộ hằng tháng đến kết nối trực tiếp với phụ huynh.
                </p>
                <div className="pub-hero-ctas">
                  <Link to="/login" className="pub-btn pub-btn-primary">
                    Đăng nhập trải nghiệm
                  </Link>
                  <Link to="/#chuong-trinh" className="pub-btn pub-btn-ghost">
                    Xem chương trình
                  </Link>
                </div>
              </div>

              <div className="pub-director-showcase">
                <figure className="pub-director-figure">
                  <div className="pub-director-portrait">
                    <img
                      src="/site/art-canthiepnhomnho.webp"
                      alt="Mô hình can thiệp cá nhân Trung tâm Demo"
                      width={600}
                      height={600}
                    />
                  </div>
                  <figcaption className="pub-director-caption">
                    <strong>Trung tâm Demo</strong>
                    <span>Môi trường trải nghiệm dành cho các đơn vị giáo dục hòa nhập</span>
                  </figcaption>
                </figure>
              </div>
            </div>
          </div>
        </section>

        <section className="pub-about-pillars-strip">
          <div className="pub-container">
            <div className="pub-pillar-clean-grid">
              {PILLARS.map((item) => (
                <div key={item.title} className="pub-pillar-clean">
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="pub-section pub-programs">
          <div className="pub-container">
            <div className="pub-section-head">
              <p className="pub-kicker">Điểm nổi bật</p>
              <h2 className="pub-h2">Trải nghiệm đầy đủ quy trình tại Trung tâm Demo</h2>
            </div>
            <div className="pub-program-grid">
              {HIGHLIGHTS.map((item, i) => (
                <article key={item.title} className={`pub-program tint-${i % 4}`}>
                  <div className="pub-program-art">
                    <img src={item.img} alt={item.title} loading="lazy" />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="pub-section pub-about-contact">
          <div className="pub-container">
            <div className="pub-about-contact-card">
              <div>
                <p className="pub-kicker">Thông tin liên hệ</p>
                <h2>TRUNG TÂM HỖ TRỢ PHÁT TRIỂN GIÁO DỤC HÒA NHẬP DEMO</h2>
                <ul className="pub-about-contact-list">
                  <li>
                    <i className="bi bi-geo-alt-fill" />
                    <span>
                      <strong>Địa chỉ:</strong> {address}
                    </span>
                  </li>
                  {phone && (
                    <li>
                      <i className="bi bi-telephone-fill" />
                      <span>
                        <strong>Điện thoại:</strong> <a href={telHref(phone)}>{phone}</a>
                      </span>
                    </li>
                  )}
                  <li>
                    <i className="bi bi-envelope-fill" />
                    <span>
                      <strong>Email:</strong> <a href={`mailto:${email}`}>{email}</a>
                    </span>
                  </li>
                </ul>
              </div>
              <div className="pub-about-contact-actions">
                <Link to="/login" className="pub-btn pub-btn-primary">
                  <i className="bi bi-box-arrow-in-right" /> Đăng nhập hệ thống
                </Link>
                {zalo && (
                  <a
                    href={zalo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pub-btn pub-btn-ghost"
                  >
                    Nhắn tin qua Zalo
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
