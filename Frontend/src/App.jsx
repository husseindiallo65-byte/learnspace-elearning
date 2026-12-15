import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Header from "./components/Header.jsx";
import PageLoader from "./components/PageLoader.jsx";
import Footer from "./components/Footer.jsx";
import BackToTop from "./components/BackToTop.jsx";
import Home from "./pages/Home/Home.jsx";
import Categories from "./pages/Categories/Categories.jsx";
import Contact from "./pages/Contact/Contact.jsx";
import Auth from "./pages/Auth/Auth.jsx";
import { ForgotPassword, ResetPassword, VerifyEmail } from "./pages/Auth/PasswordPages.jsx";
import Formations from "./pages/Formations/Formations.jsx";
import FormationDetail from "./pages/FormationDetail/FormationDetail.jsx";
import Course from "./pages/Course/Course.jsx";
import CoursePlayer from "./pages/Course/CoursePlayer.jsx";
import Dashboard from "./pages/Dashboard/Dashboard.jsx";
import StudentDashboard from "./pages/Dashboard/student/StudentDashboard.jsx";
import TeacherDashboard from "./pages/Dashboard/teacher/TeacherDashboard.jsx";
import AdminDashboard from "./pages/Admin/AdminDashboard.jsx";
import Profile from "./pages/Profile/Profile.jsx";
import Certificate from "./pages/Certificate/Certificate.jsx";
import CertificateVerification from "./pages/Certificate/CertificateVerification.jsx";
import NotFound from "./pages/NotFound.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
import RoleBasedRedirect from "./auth/RoleBasedRedirect.jsx";
import { useAuth } from "./auth/AuthContext.jsx";
import { getSiteSettings } from "./utils/adminSettings.js";

export default function App() {
  const location = useLocation();
  const { user, isLoading, isAuthenticated } = useAuth();
  const { pathname } = location;
  const [isRefreshing, setIsRefreshing] = useState(pathname === "/");
  const hideHeader = pathname.startsWith("/dashboard") || pathname.startsWith("/admin") || pathname.startsWith("/course/");
  const hideFooter = pathname.startsWith("/dashboard") || pathname.startsWith("/admin") || pathname.startsWith("/course/");

  useEffect(() => {
    // Le préchargeur n'apparaît que sur la page d'accueil.
    if (pathname !== "/") {
      setIsRefreshing(false);
      return undefined;
    }
    setIsRefreshing(true);
    const timeoutId = window.setTimeout(() => setIsRefreshing(false), 2000);
    return () => window.clearTimeout(timeoutId);
  }, [pathname]);

  useEffect(() => {
    const section = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (section) {
      section.scrollIntoView({ behavior: "smooth" });
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname, location.hash]);

  useEffect(() => {
    const settings = getSiteSettings();
    document.title = `${settings.name} — Apprends, progresse, réussis`;
    document.documentElement.style.setProperty("--primary", settings.accentColor);
  }, [pathname]);

  useEffect(() => {
    // L'accueil gère ses propres animations de défilement (composant Reveal).
    if (pathname === "/") return undefined;
    const targets = document.querySelectorAll(
      "main h1, main h2, main h3, main p, main .eyebrow, main .course-card, main .category-card, main .benefit-card, main .ls-feature-card, main .ls-stat-item, main .panel"
    );

    if (!("IntersectionObserver" in window)) {
      targets.forEach((target) => target.setAttribute("data-scroll-revealed", "true"));
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.setAttribute("data-scroll-revealed", "true");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -32px 0px" });

    targets.forEach((target) => {
      target.setAttribute("data-scroll-reveal", "true");
      observer.observe(target);
    });

    return () => {
      observer.disconnect();
      targets.forEach((target) => {
        target.removeAttribute("data-scroll-reveal");
        target.removeAttribute("data-scroll-revealed");
      });
    };
  }, [pathname]);

  if (isLoading) {
    return (
      <PageLoader />
    );
  }

  return (
    <div className="app-shell">
      {!hideHeader && <Header />}
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/inscription" element={<Auth mode="register" />} />
          <Route path="/connexion" element={<Auth mode="login" />} />
          <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
          <Route path="/reinitialiser-mot-de-passe" element={<ResetPassword />} />
          <Route path="/verifier-email" element={<VerifyEmail />} />
          <Route path="/formations" element={<Formations />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/formations/:id" element={<ProtectedRoute roles={["STUDENT", "TEACHER"]}><FormationDetail /></ProtectedRoute>} />
          <Route path="/course/:id" element={<ProtectedRoute roles={["STUDENT", "TEACHER", "ADMIN"]}><CoursePlayer /></ProtectedRoute>} />
          <Route path="/formations/:id/cours/:chapterId" element={<ProtectedRoute roles={["STUDENT"]}><Course /></ProtectedRoute>} />

          {/* Tableau de bord étudiant */}
          <Route
            path="/dashboard/student/pratique"
            element={
              <ProtectedRoute roles={["STUDENT"]}>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/student/*"
            element={
              <ProtectedRoute roles={["STUDENT"]}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          {/* Redirection /dashboard vers le bon tableau de bord selon le rôle */}
          <Route
            path="/dashboard"
            element={<RoleBasedRedirect />}
          />
          {/* Tableau de bord professeur */}
          <Route
            path="/dashboard/teacher/*"
            element={
              <ProtectedRoute roles={["TEACHER"]}>
                <TeacherDashboard />
              </ProtectedRoute>
            }
          />
          {/* Tableau de bord administrateur */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute roles={["ADMIN"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute roles={["ADMIN"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profil"
            element={
              <ProtectedRoute
                roles={["STUDENT", "ADMIN", "TEACHER"]}
                fallbackTo={{
                  STUDENT: "/dashboard",
                  ADMIN: "/admin",
                  TEACHER: "/dashboard/teacher",
                }}
              >
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute
                roles={["STUDENT", "ADMIN", "TEACHER"]}
                fallbackTo={{
                  STUDENT: "/dashboard",
                  ADMIN: "/admin",
                  TEACHER: "/dashboard/teacher",
                }}
              >
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/certificats/:id"
            element={
              <ProtectedRoute roles={["STUDENT", "ADMIN"]}>
                <Certificate />
              </ProtectedRoute>
            }
          />
          <Route
            path="/verify-certificate/:certificateId"
            element={
              <ProtectedRoute roles={["STUDENT", "ADMIN"]}>
                <CertificateVerification />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!hideFooter && <Footer />}
      {!hideHeader && <BackToTop />}
      {isRefreshing && (
        <PageLoader />
      )}
    </div>
  );
}
