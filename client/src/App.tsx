import { onAuthStateChanged, signOut, User } from "./firebase/auth";
import { doc, getDoc } from "./firebase/firestore";
import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import LoadingOverlay from "./components/LoadingOverLay";
import SpinnerComponent from "./components/SpinnerComponent";
import { startMetaSync, stopMetaSync } from "./constants/metaCache";
import { auth, db } from "./firebase.config";
import { usePresence } from "./hooks/usePresence";
import LoginPage from "./screens/login/LoginPage";
import SplashPage from "./screens/splash/SplashPage";
import { useLoadingOverLayStore, useUserStore } from "./zustand";
import { PARENT_HOME } from "./parent/parentAccount";

// Route-level code splitting: heavy screens (docx/xlsx export, report editor...)
// are only downloaded when the user opens them.
const ChildrenPage = lazy(() => import("./screens/children/ChildrenPage"));
const AddReportPage = lazy(() => import("./screens/addreport/AddReportPage"));
const ProgressPage = lazy(() => import("./screens/progress/ProgressPage"));
const BankPage = lazy(() => import("./screens/bank/BankPage"));
const CartDemoPage = lazy(() => import("./screens/cartDemo/CartDemoPage"));
const ChangePasswordPage = lazy(() => import("./screens/changepassword/ChangePasswordPage"));
const Dashboard = lazy(() => import("./screens/dashboard/Dashboard"));
const ForgotPasswordPage = lazy(() => import("./screens/forgotpassword/ForgotPasswordPage"));
const GeneralPage = lazy(() => import("./screens/general/GeneralPage"));
const PendingPage = lazy(() => import("./screens/pending/PendingPage"));
const PlanPage = lazy(() => import("./screens/plan/PlanPage"));
const PlanDetailPage = lazy(() => import("./screens/plandetail/PlanDetailPage"));
const ReportDetailPage = lazy(() => import("./screens/reportdetail/ReportDetailPage"));
const TargetPage = lazy(() => import("./screens/target/TargetPage"));
const UserDetailPage = lazy(() => import("./screens/userdetail/UserDetailPage"));
const RegisterPage = lazy(() => import("./screens/register/RegisterPage"));
const ReportPage = lazy(() => import("./screens/report/ReportPage"));
// Public website (no sign-in) and its content admin.
const HomePage = lazy(() => import("./site/public/HomePage"));
const AboutPage = lazy(() => import("./site/public/AboutPage"));
const BlogListPage = lazy(() => import("./site/public/BlogListPage"));
const PostPage = lazy(() => import("./site/public/PostPage"));
const ContentAdminPage = lazy(() => import("./screens/site-admin/ContentAdminPage"));
// Parent portal (one login per child) + its staff/admin screens.
const ParentPortalPage = lazy(() => import("./parent/ParentPortalPage"));
const ParentHubPage = lazy(() => import("./screens/parenthub/ParentHubPage"));
const ChildLibraryPage = lazy(() => import("./screens/library/ChildLibraryPage"));
const AnnouncementsPage = lazy(() => import("./screens/announcements/AnnouncementsPage"));
const PostEditorPage = lazy(() => import("./screens/site-admin/PostEditorPage"));

/** Pages visitors see without signing in: rendered at once, no splash. */
const isPublicPath = (path: string) =>
  path === "/" || path === "/gioi-thieu" || path === "/blog" || path.startsWith("/blog/");

const PublicFallback = () => <div style={{ minHeight: "100vh", background: "#f7fbff" }} />;

const RouteFallback = () => <SpinnerComponent />;

type AuthState = {
  user: User | null;
  isLoading: boolean;
};

export default function App() {
  usePresence();
  const location = useLocation();
  const isPublic = isPublicPath(location.pathname);
  const { setUser, user } = useUserStore();
  const isAdmin = user && user.role === 'admin'
  const isParent = user?.role === "parent";
  const { loadingOverLay } = useLoadingOverLayStore();
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    isLoading: true,
  });

  const [progress, setProgress] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  // Splash progress 0 -> 99% while auth loads. Not on public pages: the timer
  // re-renders App (and the whole homepage under it) 60 times a second.
  useEffect(() => {
    if (authReady || isPublic) return;

    const duration = 1200;
    const maxProgress = 99;
    const intervalTime = 16;

    const step = maxProgress / (duration / intervalTime);

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= maxProgress) return maxProgress;
        return Math.min(prev + step, maxProgress);
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [authReady, isPublic]);

  // Check auth + load user profile
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      try {
        if (currentUser) {
          const userRef = doc(db, "users", currentUser.uid);

          const result = await getDoc(userRef);

          // Parent login: profile in parentAccounts (no staff rights anywhere).
          if (!result.exists()) {
            const parentSnap = await getDoc(doc(db, "parentAccounts", currentUser.uid)).catch(() => null);
            if (parentSnap && parentSnap.exists()) {
              const p: any = parentSnap.data();
              setUser({
                id: currentUser.uid,
                role: "parent",
                fullName: p.displayName || "Phụ huynh",
                childId: p.childId,
                username: p.username,
              } as any);
              setAuthState({ user: currentUser, isLoading: false });
              return;
            }
          }

          if (!result.exists()) {
            await signOut(auth);

            // handleToastWarn(
            //   "Tài khoản chưa được cấp quyền, vui lòng liên hệ admin!",
            // );

            setUser(null);

            setAuthState({
              user: null,
              isLoading: false,
            });

            return;
          }

          setUser({
            ...result.data(),
            id: currentUser.uid,
          } as any);

          setAuthState({
            user: currentUser,
            isLoading: false,
          });
        } else {
          setUser(null);

          setAuthState({
            user: null,
            isLoading: false,
          });
        }
      } catch (error) {
        console.error("Auth error:", error);

        setUser(null);

        setAuthState({
          user: null,
          isLoading: false,
        });
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [setUser]);

  // Live Meta listener (cache invalidation) only while signed in.
  const signedInUid = authState.user?.uid;
  useEffect(() => {
    // Parents cannot read Meta: their data comes from /api/fn only.
    if (!signedInUid || isParent) return;
    startMetaSync();
    return () => stopMetaSync();
  }, [signedInUid, isParent]);

  // Khi auth xong => lên 100% rồi vào app
  useEffect(() => {
    if (!authReady) return;

    setProgress(100);

    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 500);

    return () => clearTimeout(timer);
  }, [authReady]);

  if (isPublic) {
    return (
      <>
        <Suspense fallback={<PublicFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/gioi-thieu" element={<AboutPage />} />
            <Route path="/blog" element={<BlogListPage />} />
            <Route path="/blog/:slug" element={<PostPage />} />
          </Routes>
        </Suspense>
        <ToastContainer />
      </>
    );
  }

  if (showSplash || authState.isLoading) {
    return <SplashPage progress={Math.round(progress)} />;
  }

  // Parent accounts only ever see their portal.
  if (authState.user && isParent) {
    return (
      <>
        <Suspense fallback={<PublicFallback />}>
          <Routes>
            <Route path={PARENT_HOME} element={<ParentPortalPage />} />
            <Route path="*" element={<Navigate to={PARENT_HOME} replace />} />
          </Routes>
        </Suspense>
        <ToastContainer />
      </>
    );
  }

  return (
    <div>
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route
          path="/login"
          element={authState.user ? <Navigate to="/app" replace /> : <LoginPage />}
        />
        <Route
          path="register"
          element={
            isAdmin ? (
              <RegisterPage />
            ) : (
              <Navigate to='/app' replace />
            )
          }
        />
        <Route
          path="/app"
          element={
            authState.user ? <ChildrenPage /> : <Navigate to="/login" replace />
          }
        />
        <Route
          path="/app/thong-bao"
          element={authState.user ? <AnnouncementsPage /> : <Navigate to="/login" replace />}
        />
        <Route
          path={PARENT_HOME}
          element={<Navigate to={authState.user ? "/app" : "/login"} replace />}
        />
        <Route
          path="/app/noi-dung"
          element={authState.user ? <ContentAdminPage /> : <Navigate to="/login" replace />}
        />
        <Route
          path="/app/noi-dung/bai-viet/:id"
          element={authState.user ? <PostEditorPage /> : <Navigate to="/login" replace />}
        />

        <Route path="forgotpassword" element={<ForgotPasswordPage />} />

        <Route
          path="home/:childId"
          element={authState.user ? <Dashboard /> : <Navigate to="/login" replace />}
        >
          <Route path="general" element={<GeneralPage />} />
          <Route path="bank" element={<BankPage />} />
          <Route path="bank/:bankId" element={<TargetPage />} />
          <Route path="bank/:bankId/:skillId" element={<TargetPage />} />
          <Route path="plan" element={<PlanPage />} />
          <Route path="plan/:id" element={<PlanDetailPage />} />
          <Route path="report" element={<ReportPage />} />
          <Route path="report/:id" element={<ReportDetailPage />} />
          <Route path="pending" element={<PendingPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="thu-vien" element={<ChildLibraryPage />} />
          <Route path="phu-huynh" element={<ParentHubPage />} />
          <Route path="cart" element={<CartDemoPage />} />
          <Route path="addreport" element={<AddReportPage />} />

          <Route path="profile" element={<UserDetailPage />} />
          <Route path="changepassword" element={<ChangePasswordPage />} />

          {/* <Route path="media" element={<MediaLibraryBootstrapGreen />} /> */}
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>

      <ToastContainer />
      <LoadingOverlay show={loadingOverLay} />
    </div>
  );
}