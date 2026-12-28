import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { icon192 } from "../../constants/info";
import { useUserStore } from "../../zustand";
import { SiteHome } from "../siteTypes";
import { canEditContent } from "../permissions";
import { telHref, zaloHref } from "./useSite";
import { PARENT_HOME } from "../../parent/parentAccount";
import "./public.css";

const FONT_ID = "hv-public-font";
function ensureFont() {
  if (document.getElementById(FONT_ID)) return;
  const pre = document.createElement("link");
  pre.rel = "preconnect";
  pre.href = "https://fonts.gstatic.com";
  pre.crossOrigin = "anonymous";
  const link = document.createElement("link");
  link.id = FONT_ID;
  link.rel = "stylesheet";
  link.href =
    "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap";
  document.head.append(pre, link);
}

const NAV = [
  { label: "Giới thiệu", to: "/gioi-thieu" },
  { label: "Chương trình", hash: "chuong-trinh" },
  { label: "Đội ngũ", hash: "doi-ngu" },
  { label: "Kiến thức", to: "/blog" },
  { label: "Liên hệ", hash: "lien-he" },
];

export default function PublicLayout({
  home,
  children,
}: {
  home: SiteHome | null;
  children: ReactNode;
}) {
  const { user } = useUserStore();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const onHome = location.pathname === "/";
  // Signed-in parents go to their portal, staff to the app.
  const isParent = user?.role === "parent";
  const appHome = isParent ? PARENT_HOME : "/app";

  useEffect(() => {
    ensureFont();
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  const contact = home?.contact;
  const phone = contact?.phone || "";
  const zalo = contact?.zalo ? zaloHref(contact.zalo) : "";

  const navItem = (item: (typeof NAV)[number]) => {
    if (item.to) {
      const active = location.pathname.startsWith(item.to);
      return (
        <Link key={item.label} to={item.to} className={active ? "is-active" : ""}>
          {item.label}
        </Link>
      );
    }
    // On the homepage a plain anchor scrolls; elsewhere go home first.
    return onHome ? (
      <a key={item.label} href={`#${item.hash}`}>
        {item.label}
      </a>
    ) : (
      <Link key={item.label} to={`/#${item.hash}`}>
        {item.label}
      </Link>
    );
  };

  return (
    <div className="pub">
      <a className="pub-skip" href="#noi-dung">
        Bỏ qua menu
      </a>
      <header className={`pub-header ${scrolled || !onHome ? "is-solid" : ""}`}>
        <div className="pub-container pub-header-row">
          <Link to="/" className="pub-brand" aria-label="Trang chủ Trung tâm Demo">
            <img src={icon192} alt="" width={44} height={44} />
            <span>
              <strong>Trung tâm Demo</strong>
              <small>Giáo dục Hòa nhập</small>
            </span>
          </Link>

          <nav className={`pub-nav ${menuOpen ? "is-open" : ""}`} aria-label="Điều hướng chính">
            {NAV.map(navItem)}
            {user && canEditContent(user) && (
              <Link to="/app/noi-dung" className="pub-nav-manage">
                <i className="bi bi-pencil-square" /> Quản lý trang
              </Link>
            )}
          </nav>

          <div className="pub-header-cta">
            {user ? (
              <Link to={appHome} className="pub-btn pub-btn-primary pub-btn-sm">
                {isParent ? "Cổng phụ huynh" : "Vào hệ thống"} <i className="bi bi-arrow-right" />
              </Link>
            ) : (
              <Link to="/login" className="pub-btn pub-btn-primary pub-btn-sm">
                <i className="bi bi-box-arrow-in-right" /> Đăng nhập
              </Link>
            )}
            <button
              type="button"
              className="pub-menu-btn"
              aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <i className={`bi ${menuOpen ? "bi-x-lg" : "bi-list"}`} />
            </button>
          </div>
        </div>
      </header>

      <main id="noi-dung">{children}</main>

      <footer className="pub-footer">
        <div className="pub-container pub-footer-grid">
          <div className="pub-footer-brand">
            <img src={icon192} alt="Logo Trung tâm Demo" width={64} height={64} loading="lazy" />
            <p>
              <strong>Trung tâm Hỗ trợ và Phát triển Giáo dục Hòa nhập Demo</strong>
              <br />
              Đồng hành cùng gia đình trên từng bước tiến của con.
            </p>
          </div>
          <div>
            <h3>Khám phá</h3>
            <ul>
              <li><Link to="/gioi-thieu">Giới thiệu</Link></li>
              <li><Link to="/#chuong-trinh">Chương trình</Link></li>
              <li><Link to="/#doi-ngu">Đội ngũ giáo viên</Link></li>
              <li><Link to="/blog">Góc kiến thức</Link></li>
            </ul>
          </div>
          <div>
            <h3>Liên hệ</h3>
            <ul className="pub-footer-contact">
              {contact?.address && (
                <li><i className="bi bi-geo-alt" /> {contact.address}</li>
              )}
              {phone && (
                <li><i className="bi bi-telephone" /> <a href={telHref(phone)}>{phone}</a></li>
              )}
              {contact?.email && (
                <li><i className="bi bi-envelope" /> <a href={`mailto:${contact.email}`}>{contact.email}</a></li>
              )}
              {contact?.hours && (
                <li><i className="bi bi-clock" /> {contact.hours}</li>
              )}
              <li>
                <Link to={user ? appHome : "/login"}>
                  <i className="bi bi-person-lock" /> Cổng giáo viên & phụ huynh
                </Link>
              </li>
            </ul>
            <div className="pub-social">
              {contact?.facebook && (
                <a href={contact.facebook} target="_blank" rel="noopener noreferrer" className="pub-social-fb" aria-label="Facebook">
                  <i className="bi bi-facebook" />
                </a>
              )}
              {contact?.tiktok && (
                <a href={contact.tiktok} target="_blank" rel="noopener noreferrer" className="pub-social-tt" aria-label="TikTok">
                  <i className="bi bi-tiktok" />
                </a>
              )}
              {contact?.youtube && (
                <a href={contact.youtube} target="_blank" rel="noopener noreferrer" className="pub-social-yt" aria-label="YouTube">
                  <i className="bi bi-youtube" />
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="pub-container pub-footer-bottom">
          © {new Date().getFullYear()} Trung tâm Demo. Mọi quyền được bảo lưu.
        </div>
      </footer>

      {(phone || zalo) && (
        <div className="pub-float" aria-label="Liên hệ nhanh">
          {zalo && (
            <a href={zalo} target="_blank" rel="noopener noreferrer" className="pub-float-zalo" aria-label="Nhắn Zalo">
              Zalo
            </a>
          )}
          {phone && (
            <a href={telHref(phone)} className="pub-float-phone" aria-label={`Gọi ${phone}`}>
              <i className="bi bi-telephone-fill" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
