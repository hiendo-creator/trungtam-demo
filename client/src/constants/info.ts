import { FieldValue } from "../firebase/firestore";
export interface PlanCardTheme {
  bg: string;
  color: string;
  icon: string;
}

// variables:
export const CENTER_NAME =
  "TRUNG TÂM HỖ TRỢ VÀ PHÁT TRIỂN GIÁO DỤC HOÀ NHẬP DEMO";
export const FIRST_NAME = "TRUNG TÂM HỖ TRỢ VÀ PHÁT TRIỂN GIÁO DỤC HOÀ NHẬP";
export const LAST_NAME = "TRUNG TÂM DEMO";
export const activeCategoryDefault = "Jx8XkpdlcZXrrzFH6bQX";
export const indexedDBName = "TrungTamDemo";
export const ADMINID = "BxC5B8WEaPUKhXcxwbQeWzSwadF2";

// UI uses the WebP copies; the PNGs stay for the manifest, share previews and Word exports.
export const icon512 = "/icons/HVEdu-icon-512x512.webp";
export const icon192 = "/icons/HVEdu-icon-192x192.webp";
export const icon192web = "/icons/HVEdu-icon-192x192-web.png";
export const bank_nnh = "/images/ngonnguhieu.webp";
export const bank_nndd = "/images/ngonngudiendat.webp";
export const bank_vdt = "/images/vandongtinh.webp";
export const bank_vdtho = "/images/vandongtho.webp";
export const bank_tnn = "/images/tienngonngu.webp";
export const bank_gt = "/images/giaotiep.webp";
export const bank_knc = "/images/kynangchoi.webp";
export const bank_tpv = "/images/tuphucvu.webp";
export const bank_thd = "/images/tienhocduong.webp";
export const bank_hn = "/images/hocnhom.webp";
export const bank_qs = "/images/quansat.webp";
export const bank_ca = "/images/chinham.webp";
export const bank_gq = "/images/giacquan.webp";
export const bank_ctnn = "/images/canthiepnhomnho.webp";
export const bank_ctty = "/images/ttcy.webp";
export const bank_nt = "/images/nhanthuc.webp";
export const bank_knbc = "/images/kynangbatchuoc.webp";
export const bank_knxh = "/images/kynangxahoi.webp";
export const bank_sdtt = "/images/suydoantamtri.webp";

export const dashboardMenu = "/images/dashboard-menu.webp";
export const splash = "/images/splash.webp";
export const pendingPlan = "/images/pending-plan.webp";
export const pendingReport = "/images/pending-report.webp";
export const loginImg = "/images/login-img.webp";

/**
 * Deterministic index for a seed (e.g. a doc id). Used instead of Math.random()
 * during render, which made placeholder avatars/colours flicker on every re-render.
 */
export const stableIndex = (seed: string | undefined, length: number) => {
  if (!length) return 0;
  if (!seed) return 0;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return Math.abs(h) % length;
};
export const pickStable = <T,>(array: T[], seed?: string): T =>
  array[stableIndex(seed, array.length)];

export const getRandomAvatar = (seed?: string) => {
  const array = [
    { icon: bank_tnn },
    { icon: bank_gt },
    { icon: bank_knc },
    { icon: bank_tpv },
    { icon: bank_thd },
    { icon: bank_vdtho },
    { icon: bank_vdt },
    { icon: bank_hn },
    { icon: bank_nnh },
    { icon: bank_nndd },
    { icon: bank_qs },
    { icon: bank_ca },
    { icon: bank_gq },
  ];

  return pickStable(array, seed);
};
export function dateInputToString(value: string): string {
  if (!value) return "";

  const [year, month, day] = value.split("-");

  return `${day}/${month}/${year}`;
}
export function stringToDateInput(value: string): string {
  if (!value) return "";

  const [day, month, year] = value.split("/");

  if (!day || !month || !year) return "";

  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

const toneThemes = [
  {
    name: "purple",
    tone: "#8e5ce2",
  },
  {
    name: "blue",
    tone: "#1f74df",
  },
  {
    name: "green",
    tone: "#20a85b",
  },
  {
    name: "pink",
    tone: "#e85088",
  },
  {
    name: "orange",
    tone: "#f29818",
  },
  {
    name: "cyan",
    tone: "#f29818",
  },
  {
    name: "sky",
    tone: "#f29818",
  },
];
export const getToneTheme = (seed?: string) => pickStable(toneThemes, seed);
const planCardThemes = [
  {
    bg: "#fdecef",
    color: "#e84c7f",
    icon: "/icons/gim_red.png",
  },
  {
    bg: "#fff8e5",
    color: "#d9a300",
    icon: "/icons/gim_yellow.png",
  },
  {
    bg: "#eef8df",
    color: "#4caf50",
    icon: "/icons/gim_green.png",
  },
  {
    bg: "#edf7ff",
    color: "#2196f3",
    icon: "/icons/gim_blue.png",
  },
  {
    bg: "#f5efff",
    color: "#9c27b0",
    icon: "/icons/gim_violet.png",
  },
  {
    bg: "#fff1ea",
    color: "#ff6f00",
    icon: "/icons/gim_orange.png",
  },
  {
    bg: "#ebfbf8",
    color: "#009688",
    icon: "/icons/gim_cyan.png",
  },
  {
    bg: "#ebfbf8",
    color: "#064617",
    icon: "/icons/gim_white.png",
  },
];
//HVEdu
export const fieldOrder = [
  "yByjUVCWniqVshiWLn8r", // Can thiệp nhóm nhỏ 2–3 trẻ
  "sWobMN7VAWLtgDdxKP2n", // Ngôn ngữ diễn đạt
  "rPZHRivhLCsJ6bECFC0O", // Vận động tinh
  "jRtks7uZ5jKw1QNLbqhu", // Tiền học đường
  "dzzd4nH9MCaxLss5iWwG", // Chỉnh âm
  "Yi5J6gNI13S9zWfQZw8e", // Giao tiếp
  "TM6PVKuFYIlbUkfOeiM0", // Kỷ năng chơi
  "Sb7af2lVreWXapcOa8yu", // Quan sát, chú ý, lắng nghe
  "Jx8XkpdlcZXrrzFH6bQX", // Tiền ngôn ngữ
  "8ftbSbuOgqf66XENkw2j", // Vận động thô
  "1pTeKHmQVYVZt2UjfCc3", // Giác quan thị giác
  "Il8L9AKjZEI0v8ekQDhy", // Giác quan thính giác
  "6rcljcLc1hJnsPugnTJH", // Giác quan xúc giác
  "sJJmAZJIrVSfJBcE1p3k", // Kỷ năng bắt chước
  "2tWH3H8idQC9WytyqZld", // Tự phục vụ
  "urRLxzPK27QnoJwKswh2", // Ngôn ngữ hiểu
  "suyDoanTamTriField01", // Suy đoán tâm trí
];

// functions:
export const calculateAgeText = (dateString: string | undefined): string => {
  if (!dateString) return "";
  const [day, month, year] = dateString.split("/").map(Number);

  const birth = new Date(year, month - 1, day);
  const today = new Date();

  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();

  if (today.getDate() < birth.getDate()) {
    months--;
  }

  if (months < 0) {
    years--;
    months += 12;
  }

  return `${years} tuổi ${months} tháng`;
};
// Field illustration/colour by field id (names change, ids don't).
const FIELD_UI_BY_ID: Record<string, { icon: string; color: string }> = {
  yByjUVCWniqVshiWLn8r: { icon: bank_ctnn, color: "orange" }, // Can thiệp nhóm
  sWobMN7VAWLtgDdxKP2n: { icon: bank_nndd, color: "yellow" }, // Ngôn ngữ diễn đạt
  rPZHRivhLCsJ6bECFC0O: { icon: bank_vdt, color: "blue" }, // Vận động tinh
  jRtks7uZ5jKw1QNLbqhu: { icon: bank_thd, color: "green" }, // Tiền học đường
  dzzd4nH9MCaxLss5iWwG: { icon: bank_ca, color: "pink" }, // Chỉnh âm
  Yi5J6gNI13S9zWfQZw8e: { icon: bank_gt, color: "green" }, // Giao tiếp
  TM6PVKuFYIlbUkfOeiM0: { icon: bank_knc, color: "pink" }, // Kỹ năng chơi
  Sb7af2lVreWXapcOa8yu: { icon: bank_qs, color: "blue" }, // Quan sát, chú ý, lắng nghe
  Jx8XkpdlcZXrrzFH6bQX: { icon: bank_tnn, color: "pink" }, // Tiền ngôn ngữ
  "8ftbSbuOgqf66XENkw2j": { icon: bank_vdtho, color: "orange" }, // Vận động thô
  "1pTeKHmQVYVZt2UjfCc3": { icon: bank_gq, color: "blue" }, // (cũ) Giác quan thị giác
  Il8L9AKjZEI0v8ekQDhy: { icon: bank_ctty, color: "green" }, // (cũ) Giác quan thính giác
  "6rcljcLc1hJnsPugnTJH": { icon: bank_gq, color: "green" }, // Giác quan
  sJJmAZJIrVSfJBcE1p3k: { icon: bank_knbc, color: "orange" }, // Kỹ năng bắt chước
  "2tWH3H8idQC9WytyqZld": { icon: bank_tpv, color: "blue" }, // Tự phục vụ
  urRLxzPK27QnoJwKswh2: { icon: bank_nnh, color: "blue" }, // Ngôn ngữ hiểu
  suyDoanTamTriField01: { icon: bank_sdtt, color: "purple" }, // Suy đoán tâm trí
};

/** Illustration + colour of a field. Pass the id: names are editable. */
export const getUIForBank = (fieldName: string, fieldId?: string) => {
  const byId = fieldId ? FIELD_UI_BY_ID[fieldId] : undefined;
  if (byId) return { icon: byId.icon, desc: "", color: byId.color };

  let icon = "";
  let desc = "";
  let color = "";

  switch (fieldName) {
    case "Ngôn ngữ hiểu":
      icon = bank_nnh;
      color = "blue";
      break;
    case "Ngôn ngữ diễn đạt":
      icon = bank_nndd;
      color = "yellow";
      break;
    case "Học nhóm":
      icon = bank_hn;
      color = "orange";
      break;
    case "Chỉnh âm":
      icon = bank_ca;
      color = "pink";
      break;
    case "Tiền học đường":
      icon = bank_thd;
      color = "green";
      break;
    case "Tự phục vụ":
      icon = bank_tpv;
      color = "blue";
      break;
      break;
    case "Tiền ngôn ngữ":
      icon = bank_tnn;
      color = "pink";
      break;
    case "Giao tiếp":
      icon = bank_gt;
      color = "green";
      break;
    case "Vận động thô":
      icon = bank_vdtho;
      color = "orange";
      break;
    case "Vận động tinh":
      icon = bank_vdt;
      color = "blue";
      break;
    case "Kỷ năng chơi":
      icon = bank_knc;
      color = "pink";
      break;
    case "Quan sát, chú ý, lắng nghe":
      icon = bank_qs;
      color = "blue";
      break;
    case "Giác quan thị giác":
      icon = bank_gq;
      color = "blue";
      break;
    case "Can thiệp nhóm nhỏ 2–3 trẻ":
      icon = bank_ctnn;
      color = "orange";
      break;
    case "Giác quan thính giác":
      icon = bank_ctty;
      color = "green";
      break;
    case "Nhận thức":
      icon = bank_nt;
      color = "pink";
      break;
    case "Kỷ năng bắt chước":
      icon = bank_knbc;
      color = "orange";
      break;
    case "Giác quan xúc giác":
      icon = bank_knxh;
      color = "green";
      break;
    case "Suy đoán tâm trí":
      icon = bank_sdtt;
      color = "purple";
      break;

    default:
      icon = bank_gq;
      color = "blue";
      break;
  }

  return { icon, desc, color };
};
export const getChildAge = (timestamp: any) => {
  if (!timestamp) return "";

  let birth: Date;

  if (timestamp instanceof Date) {
    birth = timestamp;
  } else if (typeof timestamp?.toDate === "function") {
    birth = timestamp.toDate();
  } else if (typeof timestamp?.seconds === "number") {
    birth = new Date(timestamp.seconds * 1000);
  } else {
    birth = new Date(timestamp);
  }

  if (Number.isNaN(birth.getTime())) return "";

  const today = new Date();

  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();

  if (today.getDate() < birth.getDate()) {
    months--;
  }

  if (months < 0) {
    years--;
    months += 12;
  }

  const totalMonths = years * 12 + months;

  return totalMonths >= 0 ? `${totalMonths} tháng` : "";
};
export const getPreviousMonth = () => {
  const now = new Date();
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const month = String(previous.getMonth() + 1).padStart(2, "0");
  const year = previous.getFullYear();

  return `${month}/${year}`;
};
export const getCurrentMonth = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = now.getFullYear();

  return `${month}/${year}`;
};
export const getNextMonth = () => {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const month = String(next.getMonth() + 1).padStart(2, "0");
  const year = next.getFullYear();

  return `${month}/${year}`;
};
// ---------------------------
export const formatDateSearch = (time: any) => {
  const timeMs = getTimeMs(time);

  if (!timeMs) return "";

  const date = new Date(timeMs);

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();

  return `${day}/${month}/${year} ${month}/${year} ${year}`;
};

export const handleCommentTotal = (array: any[]) => {
  // eslint-disable-next-line
  let isComment: boolean = false;
  array.map((_: any) => {
    if (_.comment && _.status === "pending") {
      isComment = true;
    }
  });

  return isComment;
};
export const parseVNDate = (dateStr: string) => {
  const [day, month, year] = dateStr.split("/").map(Number);
  return new Date(year, month - 1, day); // month - 1 vì JS đếm từ 0
};
export const calculateAgeDetail = (birthStr: string) => {
  const birth = parseVNDate(birthStr);
  const now = new Date();

  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  let days = now.getDate() - birth.getDate();

  if (days < 0) {
    months--;
    const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    days += prevMonth.getDate();
  }

  if (months < 0) {
    years--;
    months += 12;
  }

  return { years, months, days };
};
export const getCardTheme = (id: string): PlanCardTheme => {
  const hash = id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);

  return planCardThemes[hash % planCardThemes.length];
};
type TimeAtModel = {
  seconds: number;
  nanoseconds: number;
};

export const getTimeValue = (time: number | TimeAtModel | FieldValue) => {
  if (typeof time === "number") {
    return time;
  }

  if (time && typeof time === "object" && "seconds" in time) {
    return time.seconds * 1000 + time.nanoseconds / 1_000_000;
  }

  return 0;
};

export const getTimeMs = (time: any): number => {
  if (!time) return 0;

  // Firestore Timestamp instance
  if (typeof time.toMillis === "function") {
    return time.toMillis();
  }

  // Firestore Timestamp có toDate()
  if (typeof time.toDate === "function") {
    return time.toDate().getTime();
  }

  // Dạng { seconds, nanoseconds }
  if (
    typeof time === "object" &&
    "seconds" in time &&
    typeof time.seconds === "number"
  ) {
    return time.seconds * 1000 + (time.nanoseconds ?? 0) / 1_000_000;
  }

  // Date.now() hoặc timestamp number
  if (typeof time === "number") {
    return time;
  }

  // string date nếu có
  const parsed = new Date(time).getTime();

  return Number.isNaN(parsed) ? 0 : parsed;
};

export const getOnlineStatus = (status: any) => {
  if (!status) return "Chưa xác định";

  if (status.online === true) return "🟢 Đang online";

  if (!status.lastSeen) return "Chưa xác định";

  const lastSeen =
    typeof status.lastSeen === "number"
      ? status.lastSeen
      : status.lastSeen?.toDate
        ? status.lastSeen.toDate().getTime()
        : null;

  if (!lastSeen) return "Chưa xác định";

  const diff = Date.now() - lastSeen;
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return "⚪ Vừa offline";
  if (minutes < 60) return `⚪ Offline ${minutes} phút trước`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `⚪ Offline ${hours} giờ trước`;

  const days = Math.floor(hours / 24);
  return `⚪ Offline ${days} ngày trước`;
};

export const getOnlineTitleByRole = (
  status: any,
  teacherRole?: string,
  currentUserRole?: string,
) => {
  if (teacherRole === "admin" && currentUserRole !== "admin") {
    return status?.online ? "Đang online" : "Offline";
  }

  return getOnlineStatus(status);
};
