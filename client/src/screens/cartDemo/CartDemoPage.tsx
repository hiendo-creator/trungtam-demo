import { httpsCallable } from "../../firebase/functions";
import {
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "../../firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { deleteDocData } from "../../constants/firebase/deleteDocData";
import { getDocData } from "../../constants/firebase/getDocData";
import { touchMeta } from "../../constants/firebase/touchMeta";
import { describeRow, sortRowsByBank, useBankIndex } from "../../constants/bankOrder";
import {
  handleToastError,
  handleToastSuccess,
} from "../../constants/handleToast";
import {
  getCurrentMonth,
  getNextMonth,
  getPreviousMonth,
} from "../../constants/info";
import { db, functions } from "../../firebase.config";
import { PlanModel } from "../../models";
import {
  useCartEditStore,
  useCartStore,
  useChildStore,
  useFieldStore,
  useLoadingOverLayStore,
  usePlanStore,
  useSelectNavbarStore,
  useTitleNavbarStore,
  useUserStore,
} from "../../zustand";
import CartDemoCard from "./CartDemoCard";
import "./CartDemoPage.css";
import { matchesSearch } from "../../constants/searchHelper";

export default function CartDemoPage() {
  const [keyword, setKeyword] = useState("");
  const [fieldFilter, setFieldFilter] = useState("all");
  const { setTitleNavbar } = useTitleNavbarStore();
  const { setSelectNavbar } = useSelectNavbarStore();

  const navigate = useNavigate();
  const { carts, setCarts, removeCart, editCart } = useCartStore();
  const { addPlan, editPlan, plans } = usePlanStore();
  const { child } = useChildStore();
  const { user } = useUserStore();
  const canTeachChild = Boolean(
    user &&
      (user.role === "admin" || (child?.teacherIds || []).includes(user.id)),
  );
  const { cartEdit, setCartEdit } = useCartEditStore(); // thực tế nó chỉ là planId thôi
  const [title, setTitle] = useState(getCurrentMonth());
  const { setLoadingOverLay } = useLoadingOverLayStore();
  const [disable, setDisable] = useState(false);
  const [plan, setPlan] = useState<PlanModel>();
  const { fields } = useFieldStore();

  const fieldMap = useMemo(() => {
    const map: any = {};
    fields.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [fields]);

  const availableFieldIds = useMemo(() => {
    return Array.from(new Set(carts.map((c: any) => c.fieldId).filter(Boolean)));
  }, [carts]);

  const bankIndex = useBankIndex();
  // Bank v2: field -> skill -> target order, names/skills resolved once per render.
  const rowInfo = useMemo(() => {
    const map = new Map<string, ReturnType<typeof describeRow>>();
    carts.forEach((c: any) => map.set(c.id, describeRow({ ...c, targetName: c.name }, bankIndex)));
    return map;
  }, [carts, bankIndex]);

  const filteredItems = useMemo(() => {
    const items = carts.filter((item: any) => {
      if (fieldFilter !== "all" && item.fieldId !== fieldFilter) {
        return false;
      }
      if (!keyword.trim()) return true;
      const fieldName = fieldMap[item.fieldId]?.name || "";
      const skillName = rowInfo.get(item.id)?.skillName || "";
      const searchable = `${fieldName} ${skillName} ${item.name || ""} ${item.content || ""} ${item.intervention || ""}`;
      return matchesSearch(searchable, keyword);
    });
    return sortRowsByBank(items, bankIndex);
  }, [keyword, fieldFilter, carts, fieldMap, rowInfo, bankIndex]);

  useEffect(() => {
    if (carts.length > 0) {
      setDisable(false);
    } else {
      setDisable(true);
    }
  }, [carts]);

  useEffect(() => {
    if (cartEdit) {
      getDocData({ id: cartEdit, nameCollect: "plans", setData: setPlan });
    }
  }, [cartEdit]);

  useEffect(() => {
    if (plan) {
      setTitle(plan.title);
    }
  }, [plan]);

  // ---------------------

  const handleAddEditPlan = async () => {
    if (!user || !child) return;

    setLoadingOverLay(true);

    try {
      if (!cartEdit) {
        const res: any = await httpsCallable(
          functions,
          "createPlanFromCarts",
        )({
          title,
          childId: child.id,
          carts,
        });

        addPlan({
          id: res.data.planId,
          type: "KH",
          title,
          childId: child.id,
          teacherIds: child.teacherIds,
          authorId: user.id,
          status: "pending",
          comment: "",
          updateById: user.id,
          createAt: Date.now(),
          updateAt: Date.now(),
        });

        handleToastSuccess("Thêm mới kế hoạch thành công !");
      } else {
        await httpsCallable(
          functions,
          "updatePlanFromCarts",
        )({
          planId: cartEdit,
          childId: child.id,
          carts,
          title,
        });

        const index = plans.findIndex((item) => item.id === cartEdit);

        if (index !== -1) {
          editPlan(cartEdit, {
            ...plans[index],
            title,
            updateById: user.id,
            updateAt: Date.now(),
          });
        }

        handleToastSuccess("Chỉnh sửa kế hoạch thành công !");
      }

      setCarts([]);
      setTitle("");
      setCartEdit(null);

      navigate("../pending");
      setSelectNavbar("pending");
    } catch (error) {
      console.log(error);
      handleToastError(
        cartEdit
          ? "Chỉnh sửa kế hoạch thất bại !"
          : "Thêm mới kế hoạch thất bại !",
      );
    } finally {
      setLoadingOverLay(false);
    }
  };
  const handleSaveCart = () => {
    setLoadingOverLay(true);
    // Only write the editable fields (writing the whole cached object back can
    // send plain {seconds,nanoseconds} maps as createAt and be rejected by rules),
    // and bump Meta/carts once instead of once per cart.
    const promiseItems = carts.map((cart) =>
      updateDoc(doc(db, "carts", cart.id), {
        intervention: cart.intervention || "",
        content: cart.content || "",
        note: typeof cart.note === "string" ? cart.note.trim().slice(0, 2000) : "",
        updateAt: serverTimestamp(),
      }),
    );

    Promise.all(promiseItems)
      .then(() => touchMeta("carts"))
      .then(() => {
        handleToastSuccess("Lưu nháp giỏ hàng thành công !");
      })
      .catch((error) => {
        handleToastError("Lưu nháp giỏ hàng thất bại !");
        console.log(error);
      })
      .finally(() => {
        setLoadingOverLay(false);
      });
  };
  const handleDeleteCart = (id: string) => {
    removeCart(id);
    // In plan-edit mode the items are planTasks (not cart docs): local only.
    if (cartEdit) return;
    deleteDocData({
      nameCollect: "carts",
      id,
      metaDoc: "carts",
    }).catch((err) => {
      console.error(err);
      handleToastError("Xóa mục tiêu khỏi giỏ thất bại!");
    });
  };
  const handleSelectIntervention = (id: string, val: string) => {
    editCart(id, val);
  };
  // console.log(carts);

  const handleDeleteAllCarts = async () => {
    if (!carts.length) return;
    if (!window.confirm("Bạn chắc chắn muốn xóa toàn bộ mục tiêu trong giỏ?")) {
      return;
    }
    setLoadingOverLay(true);
    try {
      if (!cartEdit) {
        await Promise.all(
          carts.map((c) => deleteDoc(doc(db, "carts", c.id))),
        );
        await touchMeta("carts");
      }
      setCarts([]);
      setCartEdit(null);
      handleToastSuccess("Đã xóa toàn bộ giỏ mục tiêu!");
    } catch (error) {
      console.error(error);
      handleToastError("Xóa giỏ mục tiêu thất bại!");
    } finally {
      setLoadingOverLay(false);
    }
  };

  if (child && !canTeachChild) {
    return (
      <section className="detail-card student-card" style={{ padding: 24 }}>
        <h3 style={{ marginTop: 0 }}>Quyền Quản lý duyệt kế hoạch & báo cáo</h3>
        <p style={{ marginBottom: 0, color: "#475569" }}>
          Bạn đang phụ trách vai trò <b>Quản lý</b> cho trẻ này nên chỉ có quyền
          xem, góp ý và duyệt kế hoạch / báo cáo, không thao tác trên giỏ mục tiêu.
        </p>
      </section>
    );
  }

  return (
    <>
      {carts.length > 0 && (
        <section className="cart-demo-actions" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div className="cart-demo-search">
            <i className="bi bi-search"></i>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm kiếm mục tiêu trong giỏ..."
            />
          </div>

          <select
            className="form-select"
            style={{ width: "220px", height: "46px", borderRadius: "10px" }}
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
          >
            <option value="all">Tất cả lĩnh vực ({carts.length})</option>
            {availableFieldIds.map((fid) => (
              <option key={fid} value={fid}>
                {fieldMap[fid]?.name || fid}
              </option>
            ))}
          </select>

          <div className="cart-demo-action-buttons">
            <button
              type="button"
              className="btn-outline-danger-soft"
              onClick={handleDeleteAllCarts}
            >
              <i className="bi bi-trash3"></i>
              Xóa tất cả
            </button>
            <button
              type="button"
              className="btn-primary-blue"
              onClick={disable ? undefined : handleAddEditPlan}
            >
              <i className="bi bi-send-check"></i>
              {cartEdit ? "Lưu kế hoạch" : "Gửi chờ duyệt"}
            </button>
          </div>
        </section>
      )}

      <section className="cart-demo-grid">
        {filteredItems.map((item) => (
          <CartDemoCard
            key={item.id}
            item={item}
            fieldMap={fieldMap}
            info={rowInfo.get(item.id)}
            handleDeleteCart={handleDeleteCart}
            handleSelectIntervention={handleSelectIntervention}
          />
        ))}
      </section>

      <footer className="cart-demo-footerbar">
        <div className="cart-demo-total">
          <i className="bi bi-bullseye"></i>
          <div>
            <span>Tổng số mục tiêu</span>
            <strong>{String(filteredItems.length).padStart(2, "0")}</strong>
          </div>
        </div>

        <div className="cart-demo-note">
          <i className="bi bi-info-circle"></i>
          <span>
            Bạn có thể tạo kế hoạch can thiệp hoặc báo cáo can thiệp từ các mục
            tiêu trong giỏ.
          </span>
        </div>

        <Link
          to="../bank"
          onClick={() => {
            setTitleNavbar({
              title: "Ngân hàng mục tiêu",
              subTitle: "Chọn lĩnh vực để xem và chọn mục tiêu",
            });
            setSelectNavbar("bank");
          }}
          className="cart-demo-continue"
        >
          <i className="bi bi-cart3"></i>
          Tiếp tục chọn mục tiêu
        </Link>

        {carts.length > 0 && (
          <>
            <div className="cart-demo-month">
              <i className="bi bi-calendar3"></i>

              <select value={title} onChange={(e) => setTitle(e.target.value)}>
                <option value={getPreviousMonth()}>{getPreviousMonth()}</option>
                <option value={getCurrentMonth()}>{getCurrentMonth()}</option>
                <option value={getNextMonth()}>{getNextMonth()}</option>
              </select>
            </div>

            {!cartEdit && (
              <button
                className="btn-primary-blue footer-create"
                style={{ background: "#2d9c4b" }}
                onClick={handleSaveCart}
              >
                <i className="bi bi-floppy"></i>
                Lưu nháp
              </button>
            )}
            <button
              className="btn-primary-blue footer-create"
              onClick={disable ? undefined : handleAddEditPlan}
            >
              {cartEdit ? (
                <>
                  <i className="bi bi-floppy-fill" />
                  Lưu kế hoạch
                </>
              ) : (
                <>
                  <i className="bi bi-send-check-fill" />
                  Gửi chờ duyệt
                </>
              )}
            </button>
          </>
        )}
      </footer>
    </>
  );
}
