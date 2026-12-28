import PizZip from "pizzip";
import { saveAs } from "file-saver";
import { ChildrenModel, UserModel } from "../models";
import { compareVietnameseName } from "./searchHelper";

type ExcelColumn = {
  header: string;
  width: number;
  align?: "left" | "center";
};

type ExcelSheet = {
  name: string;
  columns: ExcelColumn[];
  rows: (string | number)[][];
};

function xmlEscape(val: unknown): string {
  return String(val ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colIndexToLetter(idx: number): string {
  let n = idx + 1;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/*?:[\]]/g, " ").trim().slice(0, 31) || "Sheet1";
}

function buildWorksheetXml(sheet: ExcelSheet): string {
  const colCount = sheet.columns.length;
  const lastCol = colIndexToLetter(Math.max(colCount - 1, 0));
  const totalRows = sheet.rows.length + 1;

  const colsXml = sheet.columns
    .map(
      (col, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${col.width}" customWidth="1"/>`,
    )
    .join("");

  const headerCells = sheet.columns
    .map((col, cIdx) => {
      const ref = `${colIndexToLetter(cIdx)}1`;
      return `<c r="${ref}" s="1" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(col.header)}</t></is></c>`;
    })
    .join("");

  const dataRowsXml = sheet.rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 2;
      const isZebra = rIdx % 2 === 1;
      const cells = sheet.columns
        .map((col, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
          const raw = row[cIdx];
          const isCenter = col.align === "center";
          const styleId = isCenter ? (isZebra ? 4 : 3) : isZebra ? 2 : 0;

          if (typeof raw === "number" && Number.isFinite(raw)) {
            return `<c r="${ref}" s="${styleId}"><v>${raw}</v></c>`;
          }
          const text = xmlEscape(raw ?? "");
          return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
        })
        .join("");

      return `<row r="${rowNum}">${cells}</row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>
    <row r="1" ht="28" customHeight="1">${headerCells}</row>
    ${dataRowsXml}
  </sheetData>
  <autoFilter ref="A1:${lastCol}${totalRows}"/>
</worksheet>`;
}

export function downloadExcelWorkbook(fileName: string, sheets: ExcelSheet[]) {
  const zip = new PizZip();

  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetOverrides}
</Types>`,
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  );

  const sheetsXml = sheets
    .map(
      (s, i) =>
        `<sheet name="${xmlEscape(sanitizeSheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join("");

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetsXml}</sheets>
</workbook>`,
  );

  const sheetRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");

  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheetRels}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
  );

  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0D47A1"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF4F8FD"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD6E2F0"/></left>
      <right style="thin"><color rgb="FFD6E2F0"/></right>
      <top style="thin"><color rgb="FFD6E2F0"/></top>
      <bottom style="thin"><color rgb="FFD6E2F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`,
  );

  sheets.forEach((sheet, idx) => {
    zip.file(`xl/worksheets/sheet${idx + 1}.xml`, buildWorksheetXml(sheet));
  });

  const blob = zip.generate({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`);
}

function getDateStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function exportChildrenExcel(
  childrenList: ChildrenModel[],
  teacherMap: Record<string, UserModel>,
) {
  const sorted = [...childrenList].sort((a, b) =>
    compareVietnameseName(a.fullName, b.fullName),
  );

  const columns: ExcelColumn[] = [
    { header: "STT", width: 7, align: "center" },
    { header: "Họ và tên trẻ", width: 28 },
    { header: "Tên gọi ở nhà", width: 16 },
    { header: "Ngày sinh", width: 14, align: "center" },
    { header: "Giới tính", width: 11, align: "center" },
    { header: "Trạng thái", width: 16, align: "center" },
    { header: "Giáo viên phụ trách", width: 28 },
    { header: "Giáo viên quản lý (duyệt KH/BC)", width: 28 },
    { header: "Tên phụ huynh", width: 22 },
    { header: "SĐT phụ huynh", width: 16, align: "center" },
    { header: "Địa chỉ", width: 32 },
    { header: "Ghi chú", width: 34 },
    { header: "Ảnh đại diện (URL)", width: 42 },
  ];

  const rows = sorted.map((child, idx) => {
    const teacherNames = (child.teacherIds || [])
      .map((id) => teacherMap[id])
      .filter((t) => t && (t.role !== "admin" || t.position !== "Giám đốc"))
      .map((t) => t.fullName)
      .join(", ");

    const managerNames = (child.managerIds || [])
      .map((id) => teacherMap[id]?.fullName)
      .filter(Boolean)
      .join(", ");

    const statusLabel =
      (child.status || "studying") === "paused" ? "Tạm dừng" : "Đang can thiệp";

    return [
      idx + 1,
      child.fullName || "",
      child.shortName || "",
      child.birth || "",
      child.gender || "",
      statusLabel,
      teacherNames,
      managerNames,
      child.parentName || "",
      child.parentPhone || "",
      child.address || "",
      child.note || "",
      child.avatar || "",
    ];
  });

  downloadExcelWorkbook(`TrungTamDemo_Danh_Sach_Tre_${getDateStamp()}.xlsx`, [
    {
      name: "Danh sach tre",
      columns,
      rows,
    },
  ]);
}

export function exportTeachersExcel(
  teachersList: UserModel[],
  childrenList: ChildrenModel[],
) {
  const sorted = [...teachersList].sort((a, b) =>
    compareVietnameseName(a.fullName, b.fullName),
  );

  const columns: ExcelColumn[] = [
    { header: "STT", width: 7, align: "center" },
    { header: "Họ và tên giáo viên", width: 26 },
    { header: "Tên gọi tắt", width: 15 },
    { header: "Chức vụ", width: 18 },
    { header: "Vai trò hệ thống", width: 20, align: "center" },
    { header: "Email", width: 28 },
    { header: "Số điện thoại", width: 16, align: "center" },
    { header: "Ngày sinh", width: 14, align: "center" },
    { header: "Giới tính", width: 11, align: "center" },
    { header: "Số trẻ phụ trách dạy", width: 18, align: "center" },
    { header: "Số trẻ quản lý duyệt", width: 18, align: "center" },
    { header: "Telegram Chat ID", width: 18, align: "center" },
    { header: "Ảnh đại diện (URL)", width: 42 },
  ];

  const roleLabel = (role?: string) => {
    if (role === "admin") return "Quản trị viên (admin)";
    if (role === "manager") return "Quản lý (manager)";
    return "Giáo viên (teacher)";
  };

  const rows = sorted.map((t, idx) => {
    const teachingCount = childrenList.filter((c) =>
      (c.teacherIds || []).includes(t.id),
    ).length;
    const managingCount = childrenList.filter((c) =>
      (c.managerIds || []).includes(t.id),
    ).length;

    return [
      idx + 1,
      t.fullName || "",
      t.shortName || "",
      t.position || "",
      roleLabel(t.role),
      t.email || "",
      t.phone || "",
      typeof t.birth === "string" ? t.birth : "",
      t.gender || "",
      teachingCount,
      managingCount,
      t.telegramChatId || "",
      t.avatar || "",
    ];
  });

  downloadExcelWorkbook(`TrungTamDemo_Danh_Sach_Giao_Vien_${getDateStamp()}.xlsx`, [
    {
      name: "Danh sach giao vien",
      columns,
      rows,
    },
  ]);
}
