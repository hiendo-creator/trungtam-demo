"""Build the normalized target bank (v2) JSON from the center's Excel workbook.

    python -I build_target_bank_v2.py "<DANH SÁCH MỤC TIÊU (14-12).xlsx>" data/target_bank_v2.json

Workbook layout
- Sheet 0 "Tong_quan_linh_vuc": field name | count | description | Firestore field id.
- Sheets "<n>.<Field name>": column A = skill (Kỹ năng), B = target (Mục tiêu),
  C = how-to (Cách thực hiện). Merged cells are expanded. A target spans the rows
  that share the same (merged) B cell; their C values are joined with new lines.
  A blank A inherits the previous skill. The field order is <n>, not sheet order.

SKILL_OVERRIDES fixes the rows whose skill label is misplaced in the workbook
(approved in docs/superpowers/specs/2026-12-14-target-bank-v2-design.md §6.2).
Keyed by (field order, first row of the target) -> skill name.

The output is NOT committed (firebase/scripts/data/ is gitignored): the target
bank is the center's own material.
"""
import json
import re
import sys
from collections import OrderedDict

import openpyxl

sys.stdout.reconfigure(encoding="utf-8")

ORDER_STEP = 1000
VERSION = "2026-12-14"

FIELD_RENAMES = {
    # Sheet 11 now holds all five senses (old "thị giác"/"thính giác" fields merged in).
    "6rcljcLc1hJnsPugnTJH": "Giác quan",
}
# Old fields merged into "Giác quan": hidden (kept so old plans still show names).
ARCHIVE_FIELDS = ["1pTeKHmQVYVZt2UjfCc3", "Il8L9AKjZEI0v8ekQDhy"]

_doc = "Đọc từ, câu, đoạn văn ngắn"
_cta = "Chính tả"
_ldh = "Luyện đọc hiểu"
_nbs = "Nhận biết số, dấu"
_ltu = "Lượng tương ứng với số từ 1-10"
SKILL_OVERRIDES = {
    # 4. Tiền học đường: skill labels of rows 20-31 are shifted down by one row.
    (4, 20): _doc,
    (4, 21): _cta, (4, 22): _cta, (4, 23): _cta,
    (4, 24): _ldh,
    (4, 25): _nbs, (4, 26): _nbs, (4, 27): _nbs, (4, 28): _nbs,
    (4, 29): _ltu, (4, 30): _ltu, (4, 31): _ltu,
    # 11. Giác quan: labels are centred in their block without merged cells.
    (11, 3): "Xúc giác", (11, 4): "Xúc giác", (11, 9): "Xúc giác",
    (11, 10): "Thính giác", (11, 11): "Thính giác", (11, 12): "Thính giác",
    # 12. Kỹ năng bắt chước: "Bắt chước phát âm" is written on the LAST row (66).
    **{(12, r): "Bắt chước phát âm" for r in range(45, 67)},
}
# Expected target counts per (field order, skill) after the overrides: sanity check.
EXPECT = {
    (4, _doc): 3, (4, _cta): 3, (4, _ldh): 1, (4, _nbs): 4, (4, _ltu): 3,
    (11, "Xúc giác"): 3, (11, "Thính giác"): 3,
    (12, "Bắt chước phát âm"): 12, (12, "Bắt chước hành động"): 9,
}


def clean(v):
    if v is None:
        return ""
    s = str(v).replace("\r\n", "\n").replace("\r", "\n")
    lines = [" ".join(line.split()) for line in s.split("\n")]
    return "\n".join(l for l in lines if l).strip()


def expander(ws):
    merged = {}
    for m in ws.merged_cells.ranges:
        v = ws.cell(m.min_row, m.min_col).value
        for r in range(m.min_row, m.max_row + 1):
            for c in range(m.min_col, m.max_col + 1):
                merged[(r, c)] = (v, (m.min_row, m.min_col))

    def get(r, c):
        return merged.get((r, c)) or (ws.cell(r, c).value, (r, c))

    return get


def read_overview(ws):
    meta = {}
    for row in ws.iter_rows(min_row=2, values_only=True):
        name, _count, desc, fid = (list(row) + [None] * 4)[:4]
        if name and fid:
            meta[clean(name).lower()] = {"name": clean(name), "desc": clean(desc), "id": clean(fid)}
    return meta


def parse_sheet(ws, order):
    get = expander(ws)
    header = 1
    for r in range(1, min(ws.max_row, 6) + 1):
        if "mục tiêu" in clean(ws.cell(r, 2).value).lower():
            header = r
            break

    targets = OrderedDict()  # target key -> {name, row, skill, content[], ckeys}
    cur_skill = ""
    last_key = None
    for r in range(header + 1, ws.max_row + 1):
        a, _ = get(r, 1)
        b, b_key = get(r, 2)
        c, c_key = get(r, 3)
        a, b, c = clean(a), clean(b), clean(c)
        if a:
            cur_skill = a
        if b:
            key = b_key
            if key not in targets:
                skill = SKILL_OVERRIDES.get((order, r), cur_skill)
                targets[key] = {"name": b, "row": r, "skill": skill, "content": [], "ckeys": set()}
            last_key = key
        elif not c:
            continue
        if c and last_key is not None:
            t = targets[last_key]
            if c_key not in t["ckeys"]:
                t["ckeys"].add(c_key)
                t["content"].append(c)

    skills = OrderedDict()
    seen = {}
    for t in targets.values():
        if not t["skill"]:
            raise SystemExit(f"[{order}] row {t['row']}: target without skill: {t['name'][:60]!r}")
        # Copy-pasted rows: same skill + same target name. Identical how-to ->
        # dropped; a different how-to is appended to the first one (nothing lost).
        sig = (t["skill"], t["name"])
        if sig in seen:
            first = seen[sig]
            extra = [c for c in t["content"] if c not in first["content"]]
            first["content"].extend(extra)
            DUPLICATES.append(
                f"[{order}] row {t['row']} repeats row {first['row']}"
                f"{' (how-to merged)' if extra else ''}: {t['skill']} / {t['name'][:50]}"
            )
            continue
        seen[sig] = t
        skills.setdefault(t["skill"], []).append(t)
    return skills


DUPLICATES = []


def build(path):
    wb = openpyxl.load_workbook(path)
    overview = read_overview(wb.worksheets[0])
    fields = []
    for ws in wb.worksheets[1:]:
        m = re.match(r"\s*(\d+)\s*\.\s*(.+?)\s*$", ws.title)
        if not m:
            continue
        order, sheet_name = int(m.group(1)), m.group(2)
        meta = overview.get(sheet_name.lower())
        if not meta:
            cands = [v for k, v in overview.items() if k.startswith(sheet_name.lower()) or sheet_name.lower().startswith(k)]
            if len(cands) != 1:
                raise SystemExit(f"No overview row for sheet {ws.title!r}")
            meta = cands[0]
        skills = parse_sheet(ws, order)
        fields.append({
            "id": meta["id"],
            "order": order,
            "name": FIELD_RENAMES.get(meta["id"], meta["name"]),
            "desc": meta["desc"],
            "skills": [
                {
                    "name": sname,
                    "order": (i + 1) * ORDER_STEP,
                    "targets": [
                        {"name": t["name"], "content": "\n".join(t["content"]), "order": (j + 1) * ORDER_STEP, "sourceRow": t["row"]}
                        for j, t in enumerate(ts)
                    ],
                }
                for i, (sname, ts) in enumerate(skills.items())
            ],
        })
    fields.sort(key=lambda f: f["order"])

    # sanity checks
    by = {(f["order"], s["name"]): len(s["targets"]) for f in fields for s in f["skills"]}
    for k, n in EXPECT.items():
        if by.get(k) != n:
            raise SystemExit(f"Expected {n} targets in {k}, got {by.get(k)}")
    ids = [f["id"] for f in fields]
    if len(set(ids)) != len(ids) or len(fields) != 15:
        raise SystemExit(f"Expected 15 distinct fields, got {ids}")
    return {"version": VERSION, "source": path.replace("\\", "/").split("/")[-1],
            "archiveFields": ARCHIVE_FIELDS, "fields": fields}


if __name__ == "__main__":
    bank = build(sys.argv[1])
    with open(sys.argv[2], "w", encoding="utf-8") as fh:
        json.dump(bank, fh, ensure_ascii=False, indent=1)
    total = 0
    for f in bank["fields"]:
        n = sum(len(s["targets"]) for s in f["skills"])
        total += n
        print(f"{f['order']:>2}. {f['name']:<28} skills={len(f['skills']):>3} targets={n:>3}")
    print(f"TOTAL skills={sum(len(f['skills']) for f in bank['fields'])} targets={total}")
    for d in DUPLICATES:
        print("dropped duplicate:", d)
