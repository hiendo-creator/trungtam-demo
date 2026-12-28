import { useEffect, useMemo, useState } from "react";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import { icon192 } from "../../constants/info";
import { db } from "../../firebase.config";
import { collection, getDocs } from "../../firebase/firestore";
import { setContentEditor } from "../../site/siteApi";
import { slugify } from "../../site/siteUtils";

interface StaffRow {
  id: string;
  fullName: string;
  email: string;
  role: string;
  avatar: string;
  contentEditor: boolean;
}

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  teacher: "Giáo viên",
  manager: "Quản lý",
};

export default function EditorsTab() {
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let alive = true;
    getDocs(collection(db, "users"))
      .then((snap) => {
        if (!alive) return;
        const list = snap.docs.map((d) => {
          const v = d.data() || {};
          return {
            id: d.id,
            fullName: v.fullName || "(Chưa có tên)",
            email: v.email || "",
            role: v.role || "",
            avatar: v.avatar || "",
            contentEditor: v.contentEditor === true,
          };
        });
        list.sort((a, b) => {
          const ra = a.role === "admin" ? 0 : 1;
          const rb = b.role === "admin" ? 0 : 1;
          return ra - rb || a.fullName.localeCompare(b.fullName, "vi");
        });
        setRows(list);
      })
      .catch((err) => {
        handleToastError(err?.message || "Không tải được danh sách nhân viên.");
        if (alive) setRows([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const shown = useMemo(() => {
    const q = slugify(search);
    return (rows || []).filter((r) => !q || slugify(`${r.fullName} ${r.email}`).includes(q));
  }, [rows, search]);

  const editorCount = (rows || []).filter((r) => r.contentEditor && r.role !== "admin").length;

  const toggle = async (row: StaffRow, value: boolean) => {
    setSaving(row.id);
    try {
      await setContentEditor(row.id, value);
      setRows((prev) => (prev || []).map((r) => (r.id === row.id ? { ...r, contentEditor: value } : r)));
      handleToastSuccess(
        value ? `Đã cấp quyền biên tập cho ${row.fullName}` : `Đã bỏ quyền biên tập của ${row.fullName}`,
      );
    } catch (err: any) {
      handleToastError(err?.message || "Cập nhật quyền thất bại.");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="sa-card">
      <h2 className="sa-card-title">
        <i className="bi bi-person-check" /> Người biên tập nội dung
      </h2>
      <p className="sa-hint" style={{ marginTop: -4 }}>
        Người có quyền này được viết, đăng, gỡ bài, sửa nội dung trang chủ và quản lý thư viện ảnh. Quyền này không thay
        đổi vai trò giáo viên/quản lý của họ trong hệ thống. Hiện có {editorCount} người biên tập (ngoài admin).
      </p>
      <input
        className="sa-input"
        type="search"
        placeholder="Tìm nhân viên…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ maxWidth: 320, margin: "6px 0 10px" }}
        aria-label="Tìm nhân viên"
      />
      {rows === null ? (
        <div className="sa-loading">Đang tải…</div>
      ) : shown.length === 0 ? (
        <div className="sa-empty">Không tìm thấy nhân viên.</div>
      ) : (
        shown.map((r) => {
          const isAdmin = r.role === "admin";
          return (
            <div className="sa-user-row" key={r.id}>
              <img src={r.avatar || icon192} alt="" loading="lazy" />
              <div className="sa-grow">
                <div className="sa-user-name">{r.fullName}</div>
                <div className="sa-user-sub">
                  {ROLE_LABEL[r.role] || r.role}
                  {r.email && ` · ${r.email}`}
                </div>
              </div>
              {isAdmin ? (
                <span className="sa-hint">Luôn có quyền</span>
              ) : (
                <label className="sa-switch">
                  <input
                    type="checkbox"
                    checked={r.contentEditor}
                    disabled={saving === r.id}
                    onChange={(e) => toggle(r, e.target.checked)}
                  />
                  <span className="track" />
                  <span className="sa-hint">Biên tập nội dung</span>
                </label>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
