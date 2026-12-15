import { useEffect, useRef, useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import { LayoutDashboard, LogOut } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { getSiteSettings } from "../utils/adminSettings.js";

/** Unique barre de navigation du site (visiteurs et utilisateurs connectés). */
export default function Header() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { isAuthenticated, logout, user, homePath } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const userRef = useRef(null);
  const displayName = user?.name || user?.fullName || user?.email || "Utilisateur";
  const initials = displayName.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "U";

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (event) => { if (!userRef.current?.contains(event.target)) setMenuOpen(false); };
    const onKey = (event) => { if (event.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menuOpen]);
  const siteSettings = getSiteSettings();
  const close = () => setOpen(false);

  const handleLogout = () => {
    logout();
    close();
    setMenuOpen(false);
    navigate("/");
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" onClick={close}>
          <span className="brand-icon" aria-hidden="true" />
          {siteSettings.name}
        </Link>
        <button className="menu-toggle" type="button" onClick={() => setOpen(!open)} aria-label="Ouvrir le menu" aria-expanded={open}>
          {open ? "✕" : "☰"}
        </button>
        <nav className={`main-nav ${open ? "is-open" : ""}`} aria-label="Navigation principale">
          <NavLink to="/" end onClick={close}>Accueil</NavLink>
          <NavLink to="/formations" onClick={close}>Formations</NavLink>
          <NavLink to="/categories" onClick={close}>Catégories</NavLink>
          <NavLink to="/contact" onClick={close}>Contact</NavLink>
          {isAuthenticated && (
            <>
              <NavLink className="mobile-only-link" to={homePath} onClick={close}>Mon tableau de bord</NavLink>
              <button className="mobile-auth-action" type="button" onClick={handleLogout}>Se déconnecter</button>
            </>
          )}
        </nav>
        {isAuthenticated ? (
          <div className="header-user is-desktop-only" ref={userRef}>
            <button
              type="button"
              className="header-avatar"
              onClick={() => setMenuOpen((value) => !value)}
              aria-label={`Menu du compte de ${displayName}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              {initials}
            </button>
            {menuOpen && (
              <div className="header-account-menu" role="menu">
                <p className="header-account-name">{displayName}</p>
                <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); navigate(homePath); }}>
                  <LayoutDashboard size={15} /> Tableau de bord
                </button>
                <button type="button" role="menuitem" onClick={handleLogout}>
                  <LogOut size={15} /> Se déconnecter
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link className="button button-small header-cta" to="/connexion">Connexion</Link>
        )}
      </div>
    </header>
  );
}
