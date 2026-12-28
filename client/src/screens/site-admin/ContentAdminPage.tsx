import { ReactElement } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { icon192 } from "../../constants/info";
import { canEditContent } from "../../site/siteUtils";
import { useUserStore } from "../../zustand";
import EditorsTab from "./EditorsTab";
import HomeEditor from "./HomeEditor";
import MediaLibrary from "./MediaLibrary";
import PostsTab from "./PostsTab";
import "./siteAdmin.css";

type TabKey = "posts" | "home" | "media" | "editors";

interface TabDef {
  key: TabKey;
  label: string;
  icon: string;
  adminOnly?: boolean;
  render: () => ReactElement;
}

const TABS: TabDef[] = [
  { key: "posts", label: "Bài viết", icon: "bi-journal-richtext", render: () => <PostsTab /> },
  { key: "home", label: "Trang chủ", icon: "bi-house-heart", render: () => <HomeEditor /> },
  { key: "media", label: "Thư viện ảnh", icon: "bi-images", render: () => <MediaLibrary /> },
  { key: "editors", label: "Người biên tập", icon: "bi-person-check", adminOnly: true, render: () => <EditorsTab /> },
];

export function SiteAdminTopbar({ children }: { children?: ReactElement | ReactElement[] | null }) {
  return (
    <header className="sa-topbar">
      <Link to="/app/noi-dung" aria-label="Quản lý trang web">
        <img src={icon192} alt="Trung tâm Demo" />
      </Link>
      <h1>Quản lý trang web</h1>
      <div className="sa-spacer" />
      {children}
      <a className="sa-toplink" href="/" target="_blank" rel="noreferrer">
        <i className="bi bi-globe2" /> <span>Xem trang chủ</span>
      </a>
      <Link className="sa-toplink" to="/app">
        <i className="bi bi-arrow-left" /> <span>Về hệ thống</span>
      </Link>
    </header>
  );
}

export function NoContentAccess() {
  return (
    <div className="sa-page">
      <SiteAdminTopbar />
      <div className="sa-card sa-noaccess">
        <i className="bi bi-shield-lock" />
        <h2 style={{ fontSize: "1.2rem", fontWeight: 800, color: "#0d2450", margin: "10px 0 6px" }}>
          Bạn chưa có quyền biên tập trang web
        </h2>
        <p className="sa-hint">
          Phần này dành cho admin và nhân viên được cấp quyền “Biên tập nội dung”. Hãy liên hệ admin nếu bạn cần viết bài
          cho trang web của trung tâm.
        </p>
        <Link className="sa-btn primary" to="/app">
          <i className="bi bi-arrow-left" /> Về hệ thống
        </Link>
      </div>
    </div>
  );
}

export default function ContentAdminPage() {
  const { user } = useUserStore();
  const [params, setParams] = useSearchParams();

  if (!canEditContent(user)) return <NoContentAccess />;

  const isAdmin = user?.role === "admin";
  const tabs = TABS.filter((t) => !t.adminOnly || isAdmin);
  const current = tabs.find((t) => t.key === params.get("tab")) || tabs[0];

  return (
    <div className="sa-page">
      <SiteAdminTopbar />
      <nav className="sa-tabs" aria-label="Mục quản lý">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`sa-tab ${t.key === current.key ? "active" : ""}`}
            aria-current={t.key === current.key ? "page" : undefined}
            onClick={() => setParams(t.key === "posts" ? {} : { tab: t.key })}
          >
            <i className={`bi ${t.icon}`} /> {t.label}
          </button>
        ))}
      </nav>
      <main className="sa-body">{current.render()}</main>
    </div>
  );
}
