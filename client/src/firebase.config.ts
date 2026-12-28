import { initializeApp, FirebaseApp } from "firebase/app";
import { getAuth, Auth } from "firebase/auth";
import { getFirestore, Firestore } from "firebase/firestore";

const envConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY || "",
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN || "",
  databaseURL: process.env.REACT_APP_FIREBASE_DATABASE_URL || "",
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.REACT_APP_FIREBASE_APP_ID || "",
};

// Tự động bật Local Test Mode khi chưa điền Firebase Config (.env)
export const IS_LOCAL_MODE =
  process.env.REACT_APP_LOCAL_MODE === "true" || !envConfig.apiKey;

let app: FirebaseApp | null = null;
let db: Firestore;
let auth: Auth;
// Backend calls go to /api/fn (see firebase/functions.ts), so the Firebase
// Functions SDK is not bundled; `functions` is only a placeholder argument.
const functions = { __vercelApi: true } as const;
// Realtime Database is loaded lazily by firebase/database.ts (presence only),
// so `rtdb` is just a token passed to its ref().
const rtdb = { __lazyRtdb: true } as const;

if (!IS_LOCAL_MODE) {
  app = initializeApp(envConfig);
  db = getFirestore(app);
  auth = getAuth(app);
} else {
  db = { __local: true } as unknown as Firestore;
  auth = { __local: true, currentUser: null } as unknown as Auth;
}

export { app as firebaseApp, auth, db, functions, rtdb };
