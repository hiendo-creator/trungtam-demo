import { ReactElement, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  isTargetActive,
  reorderChanges,
  skillsOfField,
  targetsOfSkill,
  useBankIndex,
} from "../../constants/bankOrder";
import { updateBankDocs } from "../../constants/bankWrites";
import { addDocData } from "../../constants/firebase/addDocData";
import { deleteDocData } from "../../constants/firebase/deleteDocData";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import { getUIForBank } from "../../constants/info";
import { matchesSearch } from "../../constants/searchHelper";
import { serverTimestamp } from "../../firebase/firestore";
import { SkillModel, TargetModel } from "../../models";
import { CartModel } from "../../models/CartModel";
import {
  useCartStore,
  useChildStore,
  useLoadingOverLayStore,
  useSkillStore,
  useTargetStore,
  useTitleNavbarStore,
  useUserStore,
} from "../../zustand";
import AddTargetModal from "../modal/addTarget/AddTargetModal";
import SkillModal from "../modal/skill/SkillModal";
import "./TargetPage.css";

/**
 * Target bank v2, steps 2 and 3:
 *   /home/:childId/bank/:bankId            -> skills of the field (step 2)
 *   /home/:childId/bank/:bankId/:skillId   -> targets of the skill (step 3)
 * "Chọn" (add to the child's cart) = admin or the child's teacher.
 * Editing the shared bank (add / edit / move / hide) = role admin or teacher.
 */
export default function TargetPage() {
  const { bankId = "", skillId, childId } = useParams();
  const navigate = useNavigate();
  const index = useBankIndex();
  const skills = useSkillStore((s) => s.skills);
  const targets = useTargetStore((s) => s.targets);
  const user = useUserStore((s) => s.user);
  const { carts, removeCart, addCart } = useCartStore();
  const storeChild = useChildStore((s) => s.child);
  // Never write carts for the previously opened child while this one loads.
  const child = storeChild?.id === childId ? storeChild : null;
  const { setLoadingOverLay, loadingOverLay } = useLoadingOverLayStore();
  const setTitleNavbar = useTitleNavbarStore((s) => s.setTitleNavbar);

  const [keyword, setKeyword] = useState("");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [targetModal, setTargetModal] = useState<{ open: boolean; target?: TargetModel | null }>({ open: false });
  const [skillModal, setSkillModal] = useState<{ open: boolean; skill?: SkillModel | null }>({ open: false });

  const isAdmin = user?.role === "admin";
  const canEditBank = user?.role === "admin" || user?.role === "teacher";
  const canTeachChild = Boolean(
    user && child && (user.role === "admin" || (child.teacherIds || []).includes(user.id)),
  );
  const includeHidden = isAdmin && showHidden;

  const field = index.fieldById.get(bankId);
  const fieldSkills = useMemo(
    () => skillsOfField(skills, bankId, includeHidden),
    [skills, bankId, includeHidden],
  );
  const targetsBySkill = useMemo(() => {
    const map = new Map<string, TargetModel[]>();
    fieldSkills.forEach((s) => map.set(s.id, targetsOfSkill(targets, s.id, includeHidden)));
    return map;
  }, [fieldSkills, targets, includeHidden]);
  const skill = skillId ? index.skillById.get(skillId) : undefined;
  const skillIndex = skill ? fieldSkills.findIndex((s) => s.id === skill.id) : -1;
  const selectedIds = useMemo(() => new Set(carts.map((c: CartModel) => c.targetId)), [carts]);

  useEffect(() => {
    if (!field) return;
    setTitleNavbar({
      title: `${field.order ? `${field.order}. ` : ""}${field.name}`,
      subTitle: skill ? `Kỹ năng: ${skill.name}` : "Chọn kỹ năng, rồi chọn mục tiêu",
      icon: getUIForBank(field.name, field.id).icon,
    });
  }, [field, skill, setTitleNavbar]);

  useEffect(() => {
    setKeyword("");
  }, [bankId, skillId]);

  // ---------------------------------------------------------------- actions
  const toggleGoal = async (target: TargetModel) => {
    if (!user || !child || loadingOverLay || !canTeachChild) return;
    const existingCart = carts.find((cart: CartModel) => cart.targetId === target.id);
    if (!existingCart && !isTargetActive(target, index)) return;
    setLoadingOverLay(true);
    try {
      if (existingCart) {
        await deleteDocData({ nameCollect: "carts", id: existingCart.id, metaDoc: "carts" });
        removeCart(existingCart.id);
        return;
      }
      const cartValue = {
        targetId: target.id,
        name: target.name,
        fieldId: target.fieldId,
        content: target.content || "",
        intervention: "",
        childId: child.id,
        teacherIds: child.teacherIds,
        authorId: user.id,
        createAt: serverTimestamp(),
        updateAt: serverTimestamp(),
      };
      const result = await addDocData({ nameCollect: "carts", value: cartValue, metaDoc: "carts" });
      addCart({ ...(cartValue as any), id: result.id });
    } catch (err) {
      console.error("toggleGoal error:", err);
      handleToastError("Không cập nhật được giỏ mục tiêu!");
    } finally {
      setLoadingOverLay(false);
    }
  };

  const runBankAction = async (fn: () => Promise<void>, ok?: string) => {
    if (!user || busy) return;
    setBusy(true);
    try {
      await fn();
      if (ok) handleToastSuccess(ok);
    } catch (err) {
      console.error(err);
      handleToastError("Thao tác thất bại, vui lòng thử lại!");
    } finally {
      setBusy(false);
    }
  };

  const moveItem = <T extends { id: string; order?: number }>(
    coll: "skills" | "targets",
    list: T[],
    from: number,
    to: number,
  ) =>
    runBankAction(async () => {
      const changes = reorderChanges(list, from, to);
      await updateBankDocs(
        user!.id,
        coll,
        changes.map((c) => ({ id: c.id, values: { order: c.order } })),
      );
    });

  const setArchived = (coll: "skills" | "targets", item: { id: string; name: string }, archived: boolean) => {
    if (archived) {
      const what = coll === "skills" ? `kỹ năng "${item.name}" (và các mục tiêu trong đó)` : `mục tiêu "${item.name}"`;
      const ok = window.confirm(
        `Ẩn ${what} khỏi ngân hàng?\n\nKế hoạch và báo cáo cũ vẫn giữ nguyên nội dung. Chỉ Admin khôi phục được.`,
      );
      if (!ok) return;
    }
    runBankAction(
      () => updateBankDocs(user!.id, coll, [{ id: item.id, values: { archived } }]),
      archived ? "Đã ẩn." : "Đã khôi phục.",
    );
  };

  const goSkill = (s?: SkillModel) => {
    if (!s) return;
    navigate(`/home/${childId}/bank/${bankId}/${s.id}`);
  };

  // ---------------------------------------------------------------- pieces
  const actionButtons = (
    coll: "skills" | "targets",
    item: { id: string; name: string; archived?: boolean },
    list: { id: string; order?: number }[],
    pos: number,
    onEdit: () => void,
  ) =>
    canEditBank ? (
      <div className="bank-row-actions" onClick={(e) => e.stopPropagation()}>
        <button type="button" title="Sửa" onClick={onEdit} disabled={busy}>
          <i className="bi bi-pencil" />
        </button>
        <button type="button" title="Lên" onClick={() => moveItem(coll, list, pos, pos - 1)} disabled={busy || pos === 0}>
          <i className="bi bi-arrow-up" />
        </button>
        <button
          type="button"
          title="Xuống"
          onClick={() => moveItem(coll, list, pos, pos + 1)}
          disabled={busy || pos === list.length - 1}
        >
          <i className="bi bi-arrow-down" />
        </button>
        {item.archived ? (
          isAdmin && (
            <button type="button" title="Khôi phục" onClick={() => setArchived(coll, item, false)} disabled={busy}>
              <i className="bi bi-arrow-counterclockwise" />
            </button>
          )
        ) : (
          <button type="button" title="Ẩn" className="danger" onClick={() => setArchived(coll, item, true)} disabled={busy}>
            <i className="bi bi-eye-slash" />
          </button>
        )}
      </div>
    ) : null;

  const targetRow = (item: TargetModel, pos: number, list: TargetModel[], showSkill?: string) => {
    const isSelected = selectedIds.has(item.id);
    const active = isTargetActive(item, index);
    return (
      <div key={item.id} className={`bank-target-row ${isSelected ? "selected" : ""} ${item.archived ? "archived" : ""}`}>
        <div className="bank-target-no">{pos + 1}</div>
        <div className="bank-target-main">
          {showSkill && <div className="bank-target-skill">{showSkill}</div>}
          <strong>
            {item.name}
            {item.archived && <span className="bank-hidden-badge">Đã ẩn</span>}
          </strong>
          {item.content && <p>{item.content}</p>}
        </div>
        <div className="bank-target-side">
          {canTeachChild ? (
            <button
              type="button"
              className={`bank-pick ${isSelected ? "selected" : ""}`}
              onClick={() => toggleGoal(item)}
              disabled={!isSelected && !active}
            >
              {isSelected ? (
                <>
                  <i className="bi bi-check-lg" /> Đã chọn
                </>
              ) : (
                "Chọn"
              )}
            </button>
          ) : (
            <span className="bank-readonly">Chỉ xem</span>
          )}
          {!showSkill &&
            actionButtons("targets", item, list, pos, () => setTargetModal({ open: true, target: item }))}
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------- views
  const searchResults = useMemo(() => {
    if (!keyword.trim() || skillId) return null;
    return fieldSkills
      .map((s) => ({
        skill: s,
        items: (targetsBySkill.get(s.id) || []).filter((t) =>
          matchesSearch(`${t.name} ${t.content || ""} ${s.name}`, keyword),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [keyword, skillId, fieldSkills, targetsBySkill]);

  const toolbar = (
    <div className="bank-v2-toolbar">
      {!skillId && (
        <div className="target-search bank-v2-search">
          <i className="bi bi-search" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm mục tiêu trong lĩnh vực này..."
          />
        </div>
      )}
      {skillId && (
        <button
          type="button"
          className={`bank-v2-chip ${selectedOnly ? "on" : ""}`}
          onClick={() => setSelectedOnly((v) => !v)}
        >
          <i className="bi bi-check2-circle" /> {selectedOnly ? "Đang lọc đã chọn" : "Chỉ đã chọn"}
        </button>
      )}
      {isAdmin && (
        <button type="button" className={`bank-v2-chip ${showHidden ? "on" : ""}`} onClick={() => setShowHidden((v) => !v)}>
          <i className={`bi ${showHidden ? "bi-eye" : "bi-eye-slash"}`} /> {showHidden ? "Đang hiện mục đã ẩn" : "Hiện mục đã ẩn"}
        </button>
      )}
      <div style={{ flex: 1 }} />
      {canEditBank && !skillId && (
        <button className="target-add" onClick={() => setSkillModal({ open: true, skill: null })} disabled={busy}>
          <i className="bi bi-plus-lg" /> Kỹ năng
        </button>
      )}
      {canEditBank && (
        <button className="target-add" onClick={() => setTargetModal({ open: true, target: null })} disabled={busy}>
          <i className="bi bi-plus-lg" /> Mục tiêu
        </button>
      )}
    </div>
  );

  if (!field) {
    return (
      <section className="target-content">
        <div className="bank-empty">Không tìm thấy lĩnh vực. Vui lòng quay lại Ngân hàng mục tiêu.</div>
      </section>
    );
  }

  let body: ReactElement;
  if (skillId) {
    if (!skill || skill.fieldId !== bankId) {
      body = (
        <div className="bank-empty">
          Kỹ năng không còn trong lĩnh vực này.{" "}
          <button type="button" className="bank-link" onClick={() => navigate(`/home/${childId}/bank/${bankId}`)}>
            Xem danh sách kỹ năng
          </button>
        </div>
      );
    } else {
      const list = targetsOfSkill(targets, skill.id, includeHidden);
      const shown = selectedOnly ? list.filter((t) => selectedIds.has(t.id)) : list;
      body = (
        <>
          <div className="bank-skill-nav">
            <button type="button" onClick={() => navigate(`/home/${childId}/bank/${bankId}`)}>
              <i className="bi bi-list-ul" /> Tất cả kỹ năng
            </button>
            <div className="bank-skill-nav-title">
              <span>Kỹ năng {skillIndex + 1}/{fieldSkills.length}</span>
              <h2>
                {skill.name}
                {skill.archived && <span className="bank-hidden-badge">Đã ẩn</span>}
              </h2>
            </div>
            <div className="bank-skill-nav-steps">
              <button type="button" onClick={() => goSkill(fieldSkills[skillIndex - 1])} disabled={skillIndex <= 0}>
                <i className="bi bi-chevron-left" /> Trước
              </button>
              <button
                type="button"
                onClick={() => goSkill(fieldSkills[skillIndex + 1])}
                disabled={skillIndex < 0 || skillIndex >= fieldSkills.length - 1}
              >
                Sau <i className="bi bi-chevron-right" />
              </button>
            </div>
          </div>
          <div className="bank-list">
            {shown.length ? (
              shown.map((t) => targetRow(t, list.indexOf(t), list))
            ) : (
              <div className="bank-empty">
                {selectedOnly ? "Chưa chọn mục tiêu nào trong kỹ năng này." : "Kỹ năng này chưa có mục tiêu."}
              </div>
            )}
          </div>
        </>
      );
    }
  } else if (searchResults) {
    body = (
      <div className="bank-list">
        {searchResults.length ? (
          searchResults.map((g) => (
            <div key={g.skill.id} className="bank-search-group">
              <button type="button" className="bank-search-skill" onClick={() => goSkill(g.skill)}>
                {fieldSkills.indexOf(g.skill) + 1}. {g.skill.name} <i className="bi bi-chevron-right" />
              </button>
              {g.items.map((t) => {
                const list = targetsBySkill.get(g.skill.id) || [];
                return targetRow(t, list.indexOf(t), list, undefined);
              })}
            </div>
          ))
        ) : (
          <div className="bank-empty">Không có mục tiêu phù hợp.</div>
        )}
      </div>
    );
  } else {
    body = (
      <div className="bank-list">
        {fieldSkills.length ? (
          fieldSkills.map((s, pos) => {
            const items = targetsBySkill.get(s.id) || [];
            const picked = items.filter((t) => selectedIds.has(t.id)).length;
            return (
              <div
                key={s.id}
                className={`bank-skill-row ${s.archived ? "archived" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => goSkill(s)}
                onKeyDown={(e) => e.key === "Enter" && goSkill(s)}
              >
                <div className="bank-skill-no">{pos + 1}</div>
                <div className="bank-skill-main">
                  <strong>
                    {s.name}
                    {s.archived && <span className="bank-hidden-badge">Đã ẩn</span>}
                  </strong>
                  <span>
                    {items.length} mục tiêu
                    {picked > 0 && (
                      <em>
                        <i className="bi bi-check-circle-fill" /> {picked} đã chọn
                      </em>
                    )}
                  </span>
                </div>
                {actionButtons("skills", s, fieldSkills, pos, () => setSkillModal({ open: true, skill: s }))}
                <i className="bi bi-chevron-right bank-skill-arrow" />
              </div>
            );
          })
        ) : (
          <div className="bank-empty">Lĩnh vực này chưa có kỹ năng.</div>
        )}
      </div>
    );
  }

  return (
    <section className="target-content">
      <div className="target-bg-star one">★</div>
      <div className="target-bg-star two">★</div>
      <div className="target-bg-star three">★</div>
      {toolbar}
      {body}

      <AddTargetModal
        show={targetModal.open}
        target={targetModal.target}
        fieldId={bankId}
        skillId={skill?.id}
        onClose={() => setTargetModal({ open: false })}
      />
      <SkillModal
        show={skillModal.open}
        skill={skillModal.skill}
        fieldId={bankId}
        onClose={() => setSkillModal({ open: false })}
      />
    </section>
  );
}
