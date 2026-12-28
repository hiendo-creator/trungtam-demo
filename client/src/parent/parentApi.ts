import { functions } from "../firebase.config";
import { httpsCallable } from "../firebase/functions";

// Parent portal data. Everything goes through /api/fn (fn.js / localStore.ts):
// parents have no Firestore rights of their own. Times are epoch millis.

export type ParentAccount = {
  uid: string;
  childId: string;
  username: string;
  displayName: string;
  createAt: number;
  lastSeenAt: number;
};

export type ParentMessage = {
  id: string;
  childId: string;
  fromParent: boolean;
  authorId: string;
  authorName: string;
  text: string;
  refType: "" | "plan" | "report";
  refId: string;
  refLabel: string;
  createAt: number;
};

export type Homework = {
  id: string;
  childId: string;
  title: string;
  description: string;
  videoUrl: string;
  /** yyyy-mm-dd or "" */
  dueDate: string;
  authorId: string;
  authorName: string;
  createAt: number;
  updateAt: number;
  /** 0 = not done yet */
  doneAt: number;
  parentNote: string;
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: "all" | "children";
  /** staff only */
  childIds?: string[];
  pinned: boolean;
  authorName: string;
  createAt: number;
};

export type PortalPlanRow = {
  id: string;
  targetName: string;
  skillName: string;
  fieldId: string;
  intervention: string;
  content: string;
  note: string;
};

export type PortalReportRow = {
  id: string;
  planTaskId: string;
  targetName: string;
  skillName: string;
  fieldId: string;
  planContent: string;
  intervention: string;
  summary: string;
  /** 1..5, 0 = not scored */
  resultLevel: number;
};

export type PortalPlan = {
  id: string;
  title: string;
  note: string;
  authorName: string;
  createAt: number;
  updateAt: number;
  rows: PortalPlanRow[];
};

export type PortalReport = {
  id: string;
  title: string;
  planId: string;
  authorName: string;
  createAt: number;
  updateAt: number;
  rows: PortalReportRow[];
};

export type ChildMediaKind = "image" | "video" | "youtube" | "gdrive";

export type ChildMediaItem = {
  id: string;
  childId: string;
  kind: ChildMediaKind;
  source: "upload" | "link";
  provider: "cloudinary" | "r2" | "youtube" | "gdrive" | "local";
  url: string;
  rawUrl: string;
  thumbUrl: string;
  publicId: string;
  storageKey: string;
  title: string;
  note: string;
  /** yyyy-mm-dd */
  date: string;
  bytes: number;
  duration: number;
  width: number;
  height: number;
  authorId: string;
  authorName: string;
  createAt: number;
  updateAt: number;
};

export type ChildMediaSignRes = {
  success: boolean;
  provider: "cloudinary" | "r2" | "local";
  method: "POST" | "PUT" | "LOCAL";
  uploadUrl?: string;
  publicUrl?: string;
  storageKey?: string;
  fields?: Record<string, string>;
};

export type ParentPortalData = {
  account: ParentAccount;
  child: {
    id: string;
    fullName: string;
    shortName: string;
    avatar: string;
    birth: string | number;
    gender: string;
    status: string;
  };
  teachers: { id: string; fullName: string; position: string; avatar: string }[];
  fields: { id: string; name: string; order: number }[];
  levelNames: Record<number, string>;
  plans: PortalPlan[];
  reports: PortalReport[];
  homeworks: Homework[];
  messages: ParentMessage[];
  announcements: Announcement[];
  media: ChildMediaItem[];
};

export type ParentHubData = {
  account: ParentAccount | null;
  homeworks: Homework[];
  messages: ParentMessage[];
  canManageAccount: boolean;
  canEditHomework: boolean;
};

const call = async <T,>(name: string, data?: any): Promise<T> => {
  const res = await httpsCallable<any, T>(functions, name)(data);
  return res.data;
};

// ---- parent side
export const fetchParentPortal = () => call<ParentPortalData & { success: boolean }>("parentPortal");
export const parentSendMessage = (data: { text: string; refType?: string; refId?: string }) =>
  call<{ success: boolean; message: ParentMessage }>("parentSendMessage", data);
export const parentHomeworkDone = (data: { id: string; done: boolean; note?: string }) =>
  call<{ success: boolean; homework: Homework }>("parentHomeworkDone", data);

// ---- staff side
export const fetchParentHub = (childId: string) => call<ParentHubData & { success: boolean }>("parentHubGet", { childId });
export const saveParentAccount = (data: {
  childId: string;
  username?: string;
  password?: string;
  displayName?: string;
}) => call<{ success: boolean; created: boolean; passwordChanged?: boolean; account: ParentAccount }>("parentAccountSave", data);
export const deleteParentAccount = (childId: string) =>
  call<{ success: boolean; deleted: { parentAccounts?: number } }>("parentAccountDelete", { childId });
export const staffSendParentMessage = (data: { childId: string; text: string; refType?: string; refId?: string }) =>
  call<{ success: boolean; message: ParentMessage }>("parentMessageSend", data);
export const saveHomework = (data: {
  childId: string;
  id?: string;
  title: string;
  description?: string;
  videoUrl?: string;
  dueDate?: string;
}) => call<{ success: boolean; homework: Homework }>("homeworkSave", data);
export const deleteHomework = (id: string) =>
  call<{ success: boolean; deleted: { homeworks?: number } }>("homeworkDelete", { id });
export const listAnnouncements = () => call<{ success: boolean; announcements: Announcement[] }>("announcementList");
export const saveAnnouncement = (data: {
  id?: string;
  title: string;
  body?: string;
  audience: "all" | "children";
  childIds?: string[];
  pinned?: boolean;
}) => call<{ success: boolean; announcement: Announcement }>("announcementSave", data);
export const deleteAnnouncement = (id: string) =>
  call<{ success: boolean; deleted: { announcements?: number } }>("announcementDelete", { id });

// ---- child learning library ("Thư viện học tập")
export const listChildMedia = (childId: string) =>
  call<{ success: boolean; items: ChildMediaItem[]; canEdit: boolean; storageProvider: string }>("childMediaList", {
    childId,
  });
export const signChildMediaUpload = (data: {
  childId: string;
  kind: "image" | "video";
  fileName?: string;
  mimeType?: string;
  bytes?: number;
}) => call<ChildMediaSignRes>("childMediaSignUpload", data);
export const saveChildMedia = (data: {
  childId: string;
  id?: string;
  kind: ChildMediaKind;
  source: "upload" | "link";
  provider: string;
  url: string;
  rawUrl?: string;
  thumbUrl?: string;
  publicId?: string;
  storageKey?: string;
  title?: string;
  note?: string;
  date?: string;
  bytes?: number;
  duration?: number;
  width?: number;
  height?: number;
}) => call<{ success: boolean; item: ChildMediaItem }>("childMediaSave", data);
export const deleteChildMedia = (id: string) =>
  call<{ success: boolean; deleted: { childMedia?: number } }>("childMediaDelete", { id });

// ---- display helpers
export const formatDateTime = (ms: number) =>
  ms
    ? new Date(ms).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "";

export const formatDate = (ms: number) =>
  ms ? new Date(ms).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

/** "2026-12-24" -> "24/12/2026" */
export const formatDay = (day: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/** YouTube video id from a watch / youtu.be / shorts / embed link. */
export const youtubeIdOf = (url: string): string | null => {
  const m =
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(
      url || "",
    );
  return m ? m[1] : null;
};

/** Google Drive file id from /file/d/<id>, open?id=<id>, uc?id=<id>. */
export const googleDriveIdOf = (url: string): string | null => {
  const s = url || "";
  if (!/drive\.google\.com/i.test(s)) return null;
  const m =
    /\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(s) ||
    /[?&]id=([A-Za-z0-9_-]{10,})/.exec(s);
  return m ? m[1] : null;
};

export const formatBytes = (bytes: number) => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const errorText = (err: any, fallback: string) => (err && err.message) || fallback;
