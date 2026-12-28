import { useEffect, useState } from "react";
import { signInWithEmailAndPassword } from "../../firebase/auth";
import { icon512, loginImg } from "../../constants/info";
import "./LoginPage.css";
import { auth, IS_LOCAL_MODE } from "../../firebase.config";
import { Link } from "react-router-dom";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import {
  getLocalSeedUsers,
  resetLocalSeedData,
} from "../../firebase/localStore";
import { isParentEmail, loginIdToEmail } from "../../parent/parentAccount";

const Logo = () => (
  <div className="ak-login-logo">
    <img src={icon512} alt="login-logo" />
    <div className="ak-login-logo-text">TRUNG TÂM DEMO</div>
    <div className="ak-login-logo-sub">EDUCATION</div>
  </div>
);
const LoginForm = ({ loading, onSubmit, form, setForm }: any) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form className="ak-login-card" onSubmit={onSubmit}>
      <h2>Đăng nhập</h2>
      <p>Vui lòng nhập thông tin tài khoản</p>

      <label>Email hoặc tên đăng nhập</label>
      <div className="ak-input-wrap">
        <i className="bi bi-person"></i>
        <input
          type="text"
          autoCapitalize="none"
          autoComplete="username"
          spellCheck={false}
          placeholder="Giáo viên: email · Phụ huynh: tên đăng nhập"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
      </div>

      <label>Mật khẩu</label>
      <div className="ak-input-wrap">
        <i className="bi bi-lock"></i>
        <input
          type={showPassword ? "text" : "password"}
          placeholder="Nhập mật khẩu"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <button
          type="button"
          className="ak-eye"
          onClick={() => setShowPassword(!showPassword)}
        >
          <i className={showPassword ? "bi bi-eye" : "bi bi-eye-slash"}></i>
        </button>
      </div>

      <div className="ak-login-row">
        <label className="ak-remember">
          <input type="checkbox" defaultChecked />{" "}
          <span>Ghi nhớ đăng nhập</span>
        </label>
        <Link to={"../forgotpassword"}>
          <button type="button" className="ak-link-btn">
            Quên mật khẩu?
          </button>
        </Link>
      </div>

      <button className="ak-primary-btn" type="submit" disabled={loading}>
        {loading ? "Đang xử lý..." : "Đăng nhập"}
      </button>

      {/* <button className="ak-google-btn" type="button">
        <span className="ak-google-g">G</span>
        Đăng nhập với Google
      </button> */}

      <div className="ak-register-text">
        Chưa có tài khoản? <button type="button">Liên hệ Admin</button>
      </div>
    </form>
  );
};

const LoadingOverlay = ({ show }: any) => {
  if (!show) return null;
  return (
    <div className="ak-login-overlay">
      <div className="ak-loading-box">
        <div className="ak-spinner"></div>
        <strong>Đang xử lý...</strong>
        <span>Vui lòng chờ trong giây lát</span>
      </div>
    </div>
  );
};

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    email: "",
    password: "",
  });
  const [localUsers, setLocalUsers] = useState<any[]>([]);
  const [selectedLocalEmail, setSelectedLocalEmail] = useState("");

  useEffect(() => {
    if (!IS_LOCAL_MODE) return;
    getLocalSeedUsers().then((list) => {
      const sorted = [...list].sort((a, b) =>
        a.role === "admin" && b.role !== "admin"
          ? -1
          : a.role !== "admin" && b.role === "admin"
            ? 1
            : (a.fullName || "").localeCompare(b.fullName || "", "vi"),
      );
      setLocalUsers(sorted);
    });
  }, []);

  const handleQuickLogin = async (email: string) => {
    if (!email) return;
    setLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        "123456",
      );
      handleToastSuccess(
        `Xin chào ${userCredential.user.displayName || email} đã đăng nhập thành công !`,
      );
    } catch {
      handleToastError("Đăng nhập nhanh thất bại!");
    } finally {
      setLoading(false);
    }
  };

  const handleResetLocal = async () => {
    if (!window.confirm("Khôi phục toàn bộ dữ liệu test local về bản gốc?")) return;
    setLoading(true);
    try {
      await resetLocalSeedData();
      const list = await getLocalSeedUsers();
      setLocalUsers(list);
      handleToastSuccess("Đã khôi phục dữ liệu test gốc!");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    // A parent types a username: it maps to the account's internal email.
    const email = loginIdToEmail(form.email);
    await signInWithEmailAndPassword(auth, email, form.password)
      .then(async (userCredential) => {
        setLoading(false);
        handleToastSuccess(
          isParentEmail(email)
            ? "Chào mừng ba mẹ đến với Cổng phụ huynh Trung tâm Demo!"
            : `Xin chào cô ${userCredential.user.displayName || form.email} đã đăng nhập thành công !`,
        );
      })
      .catch(() => {
        handleToastError("Đăng nhập thất bại, tài khoản không chính xác !");
        setLoading(false);
      });
  };

  return (
    <div className="ak-login-page">
      <div className="ak-bg-star st1">★</div>
      <div className="ak-bg-star st2">★</div>
      <div className="ak-bg-star st3">✦</div>
      <div className="ak-login-shell">
        <section className="ak-login-left">
          <Logo />
          <div className="ak-mobile-top-illus">
            <img src={loginImg} alt="login-bg" />
          </div>
          <div className="ak-welcome">
            <h1>Chào mừng bạn trở lại 👋</h1>
            <p>Đăng nhập để tiếp tục quản lý và đồng hành cùng trẻ mỗi ngày.</p>
          </div>
          <div className="ak-desktop-illus">
            <img src={loginImg} alt="login-bg" />
          </div>
        </section>

        <section className="ak-login-right">
          <div>
            <LoginForm
              loading={loading}
              onSubmit={handleSubmit}
              form={form}
              setForm={setForm}
            />
            {IS_LOCAL_MODE && localUsers.length > 0 && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "14px 16px",
                  background: "#eef7ff",
                  border: "1px solid #b6dafd",
                  borderRadius: "14px",
                  fontSize: "13px",
                  color: "#13294b",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "8px",
                    gap: "8px",
                  }}
                >
                  <strong style={{ color: "#0058B0" }}>
                    <i className="bi bi-laptop me-1" /> Chế độ Test Local (mật khẩu bất kỳ)
                  </strong>
                  <button
                    type="button"
                    onClick={handleResetLocal}
                    style={{
                      background: "transparent",
                      color: "#c0392b",
                      fontSize: "12px",
                      fontWeight: 700,
                      textDecoration: "underline",
                    }}
                  >
                    Reset dữ liệu
                  </button>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <select
                    className="form-select form-select-sm"
                    style={{ flex: 1, minWidth: "200px" }}
                    value={selectedLocalEmail}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedLocalEmail(val);
                      if (val) {
                        setForm({ email: val, password: "123456" });
                      }
                    }}
                  >
                    <option value="">-- Chọn nhanh tài khoản --</option>
                    {localUsers.map((u) => (
                      <option key={u.id} value={u.email}>
                        {u.role === "admin" ? "⭐ [Admin]" : "👩‍🏫 [GV]"} {u.fullName} ({u.position})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedLocalEmail || loading}
                    onClick={() => handleQuickLogin(selectedLocalEmail)}
                    style={{
                      padding: "6px 14px",
                      borderRadius: "8px",
                      background: selectedLocalEmail ? "#0058B0" : "#9bb4cf",
                      color: "#fff",
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    Vào nhanh
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="ak-login-footer">
          © 2026 Trung tâm Demo Education. All rights reserved.
        </div>
      </div>
      <LoadingOverlay show={loading} />
    </div>
  );
}
