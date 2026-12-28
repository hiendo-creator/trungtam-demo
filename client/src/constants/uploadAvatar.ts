import { httpsCallable } from "../firebase/functions";
import { functions } from "../firebase.config";

/** Raw file limit before resizing (phone photos are often 4-10MB). */
const MAX_INPUT_BYTES = 15 * 1024 * 1024;
/** Avatars are shown at <= ~200px, 512px keeps them sharp on retina screens. */
const AVATAR_MAX_SIDE = 512;
const AVATAR_JPEG_QUALITY = 0.85;

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Không thể đọc file ảnh"));
    reader.readAsDataURL(file);
  });

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("File ảnh không hợp lệ"));
    img.src = src;
  });

/**
 * Resize + re-encode on the client (JPEG, max 512px). A 4MB phone photo becomes
 * ~50-100KB, so uploads are fast and always under Vercel's 4.5MB request limit.
 * Falls back to the original data URL if the browser cannot decode the image.
 */
export const fileToAvatarDataUrl = async (file: File): Promise<string> => {
  const original = await fileToDataUrl(file);
  try {
    const img = await loadImage(original);
    const scale = Math.min(1, AVATAR_MAX_SIDE / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    // White background so transparent PNGs don't turn black in JPEG.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const resized = canvas.toDataURL("image/jpeg", AVATAR_JPEG_QUALITY);
    return resized.length < original.length ? resized : original;
  } catch {
    return original;
  }
};

const validateImage = (file: File) => {
  if (!file) {
    throw new Error("Vui lòng chọn ảnh");
  }
  if (!file.type.startsWith("image/")) {
    throw new Error("File phải là hình ảnh");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("Ảnh không được vượt quá 15MB");
  }
};

export const uploadTeacherAvatar = async (file: File, teacherId: string) => {
  validateImage(file);
  const imageBase64 = await fileToAvatarDataUrl(file);

  const uploadAvatarFn = httpsCallable(functions, "uploadTeacherAvatar");
  const res: any = await uploadAvatarFn({ teacherId, imageBase64 });

  return res.data as {
    success: boolean;
    teacherId: string;
    avatar: string;
  };
};

export const uploadChildAvatar = async (file: File, childId: string) => {
  validateImage(file);
  const imageBase64 = await fileToAvatarDataUrl(file);

  const uploadAvatarFn = httpsCallable(functions, "uploadChildAvatar");
  const res: any = await uploadAvatarFn({ childId, imageBase64 });

  return res.data as {
    success: boolean;
    childId: string;
    avatar: string;
  };
};
