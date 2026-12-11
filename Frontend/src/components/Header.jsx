import { useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { getSiteSettings } from "../utils/adminSettings.js";

/** Unique barre de navigation du site (visiteurs et utilisateurs connectés). */
export default function Header() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { isAuthenticated, logout } = useAuth();
  const siteSettings = getSiteSettings();
  const close = () => setOpen(false);

  const handleLogout = () => {
    logout();
    close();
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
            <button className="mobile-auth-action" type="button" onClick={handleLogout}>Se déconnecter</button>
          )}
        </nav>
        {isAuthenticated ? (
          <button className="button button-small header-cta is-desktop-only" type="button" onClick={handleLogout}>
            <LogOut size={15} /> Se déconnecter
          </button>
        ) : (
          <Link className="button button-small header-cta" to="/connexion">Connexion</Link>
        )}
      </div>
    </header>
  );
}
