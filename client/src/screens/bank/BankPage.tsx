import { useMemo, useState } from "react";
import { useFieldStore, useUserStore } from "../../zustand";
import AddFieldModal from "../modal/addField/AddFieldModal";
import BankCard from "./BankCard";
// .target-add (toolbar button) is styled in TargetPage.css, a separate lazy chunk.
import "../target/TargetPage.css";
import "./BankPage.css";
import { visibleFields } from "../../constants/bankOrder";
import { matchesSearch } from "../../constants/searchHelper";

export default function BankPage() {
  const [keyword, setKeyword] = useState("");
  const { fields } = useFieldStore();
  const [showAddField, setShowAddField] = useState(false);
  const { user } = useUserStore();
  const isAdmin = user && user?.role === 'admin' 

  // const filteredFields = useMemo(() => {
  //   const text = keyword.trim().toLowerCase();
  //   if (!text) return fields;
  //   return fields.filter((item) => `${item.name}`.toLowerCase().includes(text));
  // }, [keyword, fields]);

  // fields
  //               .sort((a, b) => {
  //                 return fieldOrder.indexOf(a.id) - fieldOrder.indexOf(b.id);
  //               })

  // Bank v2: fields in `order`, hidden (archived) fields left out.
  const filteredFields = useMemo(() => {
    return visibleFields(fields).filter((item) => {
      if (!keyword.trim()) return true;
      return matchesSearch(`${item.name ?? ""} ${item.desc ?? ""}`, keyword);
    });
  }, [keyword, fields]);

  return (
    <section className="bank-scroll-area">
      <div className="bank-toolbar">
        {isAdmin && (
          <button className="target-add" onClick={() => setShowAddField(true)}>
            <i className="bi bi-plus-lg" />
            Thêm lĩnh vực
          </button>
        )}
        <div className="search-box">
          <i className="bi bi-search" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm kiếm lĩnh vực..."
          />
        </div>
      </div>

      <section className="bank-grid">
        {filteredFields.map((item) => (
          <BankCard key={item.id} item={item} />
        ))}
      </section>

      <AddFieldModal
        show={showAddField}
        loading={false}
        onClose={() => setShowAddField(false)}
      />
    </section>
  );
}
