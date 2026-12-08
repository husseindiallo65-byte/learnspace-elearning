import { useState, useRef, useEffect } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { logoutDemoAccount } from "../utils/demoAuth.js";
import { getSiteSettings } from "../utils/adminSettings.js";
import { LayoutDashboard, User, LogOut, ChevronDown, Settings } from "lucide-react";

export default function Header() {
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const navigate = useNavigate();
  const { isAuthenticated, role, isTeacher, isAdmin, isStudent, user } = useAuth();
  const siteSettings = getSiteSettings();
  const close = () => setOpen(false);

  // Close profile dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const goHome = () => {
    close();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const logout = () => {
    logoutDemoAccount();
    close();
    setProfileOpen(false);
    navigate("/");
  };

  function getDashboardPath() {
    switch (role) {
      case "TEACHER": return "/dashboard/teacher";
      case "ADMIN": return "/admin";
      default: return "/dashboard/student";
    }
  }

  function getDashboardLabel() {
    switch (role) {
      case "TEACHER": return "Dashboard professeur";
      case "ADMIN": return "Dashboard administrateur";
      default: return "Tableau de bord étudiant";
    }
  }

  function getProfileLink() {
    switch (role) {
      case "TEACHER": return "/profil";
      case "ADMIN": return "/admin";
      default: return "/profil";
    }
  }

  const handleDashboardClick = () => {
    close();
    if (!isAuthenticated) {
      navigate("/connexion");
      return;
    }
    navigate(getDashboardPath());
  };

  const handleProfileMenuClick = (path) => {
    setProfileOpen(false);
    if (path === "logout") {
      logout();
    } else {
      navigate(path);
    }
  };

  const getUserInitials = () => {
    if (!user) return "U";
    const firstName = user.firstName || "";
    const lastName = user.lastName || "";
    if (firstName && lastName) return `${firstName[0]}${lastName[0]}`.toUpperCase();
    if (firstName) return firstName[0].toUpperCase();
    if (user.email) return user.email[0].toUpperCase();
    return "U";
  };

  const getUserDisplayName = () => {
    if (!user) return "Utilisateur";
    const firstName = user.firstName || "";
    const lastName = user.lastName || "";
    if (firstName || lastName) return `${firstName} ${lastName}`.trim();
    return user.email || "Utilisateur";
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" onClick={close}><span className="brand-icon" aria-hidden="true" />{siteSettings.name}</Link>
        <button className="menu-toggle" onClick={() => setOpen(!open)} aria-label="Ouvrir le menu">
          {open ? "✕" : "☰"}
        </button>
        <nav className={`main-nav ${open ? "is-open" : ""}`}>
          <NavLink to="/" end onClick={goHome}>Accueil</NavLink>
          <NavLink to="/formations" onClick={close}>Formations</NavLink>
          {isAuthenticated ? (
            <NavLink to={getDashboardPath()} onClick={close}>
              <LayoutDashboard size={16} /> {getDashboardLabel()}
            </NavLink>
          ) : (
            <button type="button" className="admin-nav-link" onClick={handleDashboardClick}>
              <LayoutDashboard size={16} /> {getDashboardLabel()}
            </button>
          )}
          {isStudent ? (
            <NavLink to={getProfileLink()} onClick={close}>Mon profil</NavLink>
          ) : null}
          {isAuthenticated && (
            <button className="mobile-auth-action" type="button" onClick={logout}>Se déconnecter</button>
          )}
        </nav>
        {isAuthenticated ? (
          <div className="header-user-menu" ref={profileRef}>
            {/* User avatar button */}
            <button
              type="button"
              className="user-avatar-button"
              onClick={() => setProfileOpen(!profileOpen)}
              aria-label="Menu utilisateur"
              aria-expanded={profileOpen}
              aria-haspopup="true"
            >
              <span className="user-avatar">{getUserInitials()}</span>
              <ChevronDown size={16} className={`chevron ${profileOpen ? "open" : ""}`} />
            </button>

            {/* Profile dropdown menu */}
            {profileOpen && (
              <div className="user-dropdown" role="menu">
                <div className="dropdown-header">
                  <span className="dropdown-user-name">{getUserDisplayName()}</span>
                  <span className="dropdown-user-role">{role}</span>
                </div>
                <div className="dropdown-divider" />
                <button
                  type="button"
                  className="dropdown-item"
                  role="menuitem"
                  onClick={() => handleProfileMenuClick("/dashboard/student")}
                >
                  <LayoutDashboard size={18} />
                  <span>Dashboard Étudiant</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  role="menuitem"
                  onClick={() => handleProfileMenuClick("/admin")}
                >
                  <Settings size={18} />
                  <span>Dashboard Admin</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  role="menuitem"
                  onClick={() => handleProfileMenuClick(getProfileLink())}
                >
                  <User size={18} />
                  <span>Mon profil</span>
                </button>
                <div className="dropdown-divider" />
                <button
                  type="button"
                  className="dropdown-item dropdown-item-danger"
                  role="menuitem"
                  onClick={() => handleProfileMenuClick("logout")}
                >
                  <LogOut size={18} />
                  <span>Se déconnecter</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <button className="button button-small header-cta" type="button" onClick={logout}>Se déconnecter</button>
        )}
      </div>
    </header>
  );
}
