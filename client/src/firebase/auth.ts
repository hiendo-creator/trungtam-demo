import {
  EmailAuthProvider as FbEmailAuthProvider,
  onAuthStateChanged as fbOnAuthStateChanged,
  reauthenticateWithCredential as fbReauthenticateWithCredential,
  sendPasswordResetEmail as fbSendPasswordResetEmail,
  signInWithEmailAndPassword as fbSignInWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword as fbUpdatePassword,
  User,
} from "firebase/auth";
import { IS_LOCAL_MODE, auth as configAuth } from "../firebase.config";
import {
  getCurrentLocalAuthUser,
  localSignIn,
  localSignOut,
  localUpdatePassword,
  subscribeLocalAuth,
} from "./localStore";

export type { User };

export const onAuthStateChanged = (
  authObj: any,
  callback: (user: any) => void,
) => {
  if (IS_LOCAL_MODE) {
    return subscribeLocalAuth((u) => {
      (configAuth as any).currentUser = u;
      callback(u);
    });
  }
  return fbOnAuthStateChanged(authObj, callback);
};

export const signInWithEmailAndPassword = async (
  authObj: any,
  email: string,
  password: string,
) => {
  if (IS_LOCAL_MODE) {
    const res = await localSignIn(email, password);
    (configAuth as any).currentUser = res.user;
    return res as any;
  }
  return fbSignInWithEmailAndPassword(authObj, email, password);
};

export const signOut = async (authObj: any) => {
  if (IS_LOCAL_MODE) {
    await localSignOut();
    (configAuth as any).currentUser = null;
    return;
  }
  return fbSignOut(authObj);
};

export const sendPasswordResetEmail = async (authObj: any, email: string) => {
  if (IS_LOCAL_MODE) {
    return;
  }
  return fbSendPasswordResetEmail(authObj, email);
};

export const EmailAuthProvider = {
  credential: (email: string, password: string) => {
    if (IS_LOCAL_MODE) {
      return { email, password } as any;
    }
    return FbEmailAuthProvider.credential(email, password);
  },
};

export const reauthenticateWithCredential = async (
  user: any,
  credential: any,
) => {
  if (IS_LOCAL_MODE) {
    if (!getCurrentLocalAuthUser()) {
      throw Object.assign(new Error("Unauthenticated"), {
        code: "auth/requires-recent-login",
      });
    }
    return { user } as any;
  }
  return fbReauthenticateWithCredential(user, credential);
};

export const updatePassword = async (user: any, newPassword: string) => {
  if (IS_LOCAL_MODE) {
    await localUpdatePassword(newPassword);
    return;
  }
  return fbUpdatePassword(user, newPassword);
};
