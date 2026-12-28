import { FormEvent, useEffect, useState } from "react";
import { httpsCallable } from "../../../firebase/functions";
import { functions } from "../../../firebase.config";
import {
  handleToastError,
  handleToastSuccess,
} from "../../../constants/handleToast";
import {
  dateInputToString,
  icon512,
  stringToDateInput,
} from "../../../constants/info";
import { uploadChildAvatar } from "../../../constants/uploadAvatar";
import { ChildrenModel } from "../../../models";
import {
  useChildrenStore,
  useChildStore,
  useLoadingOverLayStore,
  useUserStore,
} from "../../../zustand";
import "./EditChildInfoModal.css";

type EditChildInfoModalProps = {
  show: boolean;
  child: ChildrenModel | null;
  onClose: () => void;
};

export default function EditChildInfoModal({
  show,
  child,
  onClose,
}: EditChildInfoModalProps) {
  const { user } = useUserStore();
  const { setChild } = useChildStore();
  const { editChild } = useChildrenStore();
  const { setLoadingOverLay } = useLoadingOverLayStore();

  const isAdmin = user?.role === "admin";

  const [fullName, setFullName] = useState("");
  const [shortName, setShortName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [gender, setGender] = useState("Nam");
  const [status, setStatus] = useState("studying");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [avatarPreview, setAvatarPreview] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!show || !child) return;
    setFullName(child.fullName || "");
    setShortName(child.shortName || "");
    setBirthday(stringToDateInput(child.birth || ""));
    setGender(child.gender || "Nam");
    setStatus(child.status || "studying");
    setParentName(child.parentName || "");
    setParentPhone(child.parentPhone || "");
    setAddress(child.address || "");
    setNote(child.note || "");
    setAvatarPreview(child.avatar || "");
    setAvatarFile(null);
    setSubmitted(false);
  }, [show, child]);

  useEffect(() => {
    if (!show) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [show, onClose]);

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  if (!show || !child) return null;

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (avatarPreview && avatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);

    if (!fullName.trim() || !birthday || !gender) {
      return;
    }

    const formattedBirth = dateInputToString(birthday);
    let finalAvatar = child.avatar || "";

    setLoadingOverLay(true);
    try {
      if (avatarFile) {
        const uploadRes = await uploadChildAvatar(avatarFile, child.id);
        finalAvatar = uploadRes.avatar;
      }

      await httpsCallable(functions, "updateChild")({
        childId: child.id,
        fullName: fullName.trim(),
        shortName: shortName.trim(),
        birth: formattedBirth,
        gender,
        avatar: finalAvatar,
        status: isAdmin ? status : child.status || "studying",
        teacherIds: child.teacherIds || [],
        managerIds: child.managerIds || [],
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
        address: address.trim(),
        note: note.trim(),
      });

      const updatedChild: ChildrenModel = {
        ...child,
        fullName: fullName.trim(),
        shortName: shortName.trim(),
        birth: formattedBirth,
        gender,
        avatar: finalAvatar,
        status: isAdmin ? status : child.status || "studying",
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
        address: address.trim(),
        note: note.trim(),
        updateAt: Date.now(),
      };

      setChild(updatedChild);
      editChild(child.id, updatedChild);
      handleToastSuccess("Đã cập nhật thông tin trẻ thành công!");
      onClose();
    } catch (err: any) {
      console.error("EditChildInfoModal submit error:", err);
      handleToastError(err?.message || "Cập nhật thông tin trẻ thất bại!");
    } finally {
      setLoadingOverLay(false);
    }
  };

  return (
    <div
      className="eci-overlay"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        className="eci-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="eci-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="eci-header">
          <div>
            <h2 id="eci-title">
              <i className="bi bi-pencil-square" /> Sửa thông tin trẻ
            </h2>
            <p>Cập nhật hồ sơ chi tiết của bé {child.fullName}</p>
          </div>
          <button
            type="button"
            className="eci-close-btn"
            aria-label="Đóng"
            onClick={onClose}
          >
            <i className="bi bi-x-lg" />
          </button>
        </header>

        <form className="eci-form" onSubmit={handleSubmit}>
          <div className="eci-body">
            <div className="eci-avatar-row">
              <img
                src={avatarPreview || icon512}
                alt={fullName || child.fullName}
                className="eci-avatar-img"
              />
              <div className="eci-avatar-info">
                <strong>Ảnh đại diện của trẻ</strong>
                <span>JPG, PNG (tự động nén)</span>
                <label className="eci-upload-btn">
                  <i className="bi bi-camera" /> Đổi ảnh đại diện
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                  />
                </label>
              </div>
            </div>

            <div className="eci-grid">
              <div className="eci-field full">
                <label htmlFor="eci-fullName">
                  Họ và tên trẻ <span className="req">*</span>
                </label>
                <input
                  id="eci-fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nhập họ và tên trẻ"
                />
                {submitted && !fullName.trim() && (
                  <small className="eci-error">Vui lòng nhập họ và tên trẻ.</small>
                )}
              </div>

              <div className="eci-field">
                <label htmlFor="eci-shortName">Biệt danh / Tên gọi ở nhà</label>
                <input
                  id="eci-shortName"
                  type="text"
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  placeholder="Ví dụ: Bon, Sóc..."
                />
              </div>

              <div className="eci-field">
                <label htmlFor="eci-birthday">
                  Ngày sinh <span className="req">*</span>
                </label>
                <input
                  id="eci-birthday"
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                />
                {submitted && !birthday && (
                  <small className="eci-error">Vui lòng chọn ngày sinh.</small>
                )}
              </div>

              <div className="eci-field">
                <label htmlFor="eci-gender">
                  Giới tính <span className="req">*</span>
                </label>
                <select
                  id="eci-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                >
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                </select>
              </div>

              {isAdmin && (
                <div className="eci-field">
                  <label htmlFor="eci-status">Trạng thái can thiệp</label>
                  <select
                    id="eci-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="studying">Đang can thiệp</option>
                    <option value="paused">Tạm dừng</option>
                  </select>
                </div>
              )}

              <div className="eci-field">
                <label htmlFor="eci-parentName">Tên phụ huynh</label>
                <input
                  id="eci-parentName"
                  type="text"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="Họ tên bố/mẹ"
                />
              </div>

              <div className="eci-field">
                <label htmlFor="eci-parentPhone">SĐT phụ huynh</label>
                <input
                  id="eci-parentPhone"
                  type="tel"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="Số điện thoại liên hệ"
                />
              </div>

              <div className="eci-field full">
                <label htmlFor="eci-address">Địa chỉ</label>
                <input
                  id="eci-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Địa chỉ gia đình trẻ"
                />
              </div>

              <div className="eci-field full">
                <label htmlFor="eci-note">Ghi chú / Đặc điểm trẻ</label>
                <textarea
                  id="eci-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Sở thích, lưu ý hỗ trợ, thông tin thêm..."
                />
              </div>
            </div>
          </div>

          <footer className="eci-footer">
            <button
              type="button"
              className="eci-btn-cancel"
              onClick={onClose}
            >
              Hủy
            </button>
            <button type="submit" className="eci-btn-save">
              <i className="bi bi-check2-circle" /> Lưu thay đổi
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
