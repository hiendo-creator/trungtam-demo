export function normalizeVietnamese(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function matchesSearch(haystack: string, keyword: string): boolean {
  const q = normalizeVietnamese(keyword);
  if (!q) return true;
  const target = normalizeVietnamese(haystack);
  if (target.includes(q)) return true;
  const tokens = q.split(" ").filter(Boolean);
  return tokens.every((token) => target.includes(token));
}

/**
 * Lấy chữ cuối cùng của họ tên tiếng Việt để sắp xếp theo bảng chữ cái A-Z.
 * Tự động bỏ biệt danh trong ngoặc đơn ở cuối (vd: "Bùi Đình Hoàng Dương ( Sóc)" -> "Dương").
 */
export function getVietnameseSortName(fullName?: string): {
  firstName: string;
  cleanedFull: string;
} {
  const cleanedFull = String(fullName || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleanedFull) return { firstName: "", cleanedFull: "" };
  const parts = cleanedFull.split(" ");
  const firstName = parts[parts.length - 1] || cleanedFull;
  return { firstName, cleanedFull };
}

export function compareVietnameseName(a?: string, b?: string): number {
  const na = getVietnameseSortName(a);
  const nb = getVietnameseSortName(b);

  const byFirst = na.firstName.localeCompare(nb.firstName, "vi", {
    sensitivity: "base",
  });
  if (byFirst !== 0) return byFirst;

  return na.cleanedFull.localeCompare(nb.cleanedFull, "vi", {
    sensitivity: "base",
  });
}
