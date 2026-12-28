import { onDisconnect, ref, remove, set } from "../firebase/database";
import { useEffect } from "react";
import { auth, rtdb } from "../firebase.config";

type Props = {
  childId?: string;
  fullName?: string;
  avatar?: string;
  role?: string;
};

export const useViewingChild = ({ childId, fullName, avatar, role }: Props) => {
  useEffect(() => {
    const uid = auth.currentUser?.uid;

    if (!uid || !childId) return;

    const viewingRef = ref(rtdb, `viewingChildren/${childId}/${uid}`);

    // Presence is best-effort: never surface unhandled rejections (e.g. after
    // sign-out the cleanup write is denied by the RTDB rules).
    set(viewingRef, {
      fullName: fullName || "",
      avatar: avatar || "",
      role: role || "",
    }).catch(() => undefined);

    Promise.resolve(onDisconnect(viewingRef).remove()).catch(() => undefined);

    return () => {
      if (!auth.currentUser) return;
      remove(viewingRef).catch(() => undefined);
    };
  }, [childId, fullName, avatar, role]);
};
