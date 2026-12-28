import { auth, IS_LOCAL_MODE } from "../firebase.config";
import { invokeLocalFunction } from "./localStore";

export function httpsCallable<RequestData = unknown, ResponseData = unknown>(
  _functionsObj: any,
  name: string,
) {
  if (IS_LOCAL_MODE) {
    return async (data?: RequestData): Promise<{ data: ResponseData }> => {
      const res = await invokeLocalFunction(name, data);
      return res as { data: ResponseData };
    };
  }

  // Production (Vercel Serverless API /api/fn — miễn phí 0đ trên Firebase Spark)
  return async (data?: RequestData): Promise<{ data: ResponseData }> => {
    const idToken = await auth.currentUser?.getIdToken();
    const res = await fetch("/api/fn", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({ name, data }),
    });

    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      const err: any = new Error(json?.message || "Yêu cầu máy chủ thất bại");
      err.code = json?.code || "functions/internal";
      throw err;
    }

    return { data: json.data as ResponseData };
  };
}
