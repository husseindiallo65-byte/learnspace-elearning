import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import authImage from "../../assets/hero-bg.jpg";
import "./Auth.css";

export default function Auth({ mode }) {
  const [showPassword, setShowPassword] = useState(false);
  const [values, setValues] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { user, login, register, isAuthenticated, homePath } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isRegistration = mode === "register";
  const sessionExpired = !isRegistration && new URLSearchParams(location.search).get("session") === "expiree";

  useEffect(() => {
    if (isAuthenticated && user) {
      const redirectTo = location.state?.from?.pathname || homePath;
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, user, location.state, navigate, homePath]);

  function update(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      if (isRegistration) {
        await register({
            name: `${values.firstName} ${values.lastName}`,
            email: values.email,
            password: values.password
        });
      } else {
        await login({ email: values.email, password: values.password });
      }
      // La redirection est gérée par useEffect via isAuthenticated
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Impossible de terminer l'opération.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={`page-section auth-page ${isRegistration ? "registration-page" : ""}`}>
      <div className="container auth-container">
        <div className="panel auth-card">
          <div className="auth-form-panel">
            <div className="auth-heading">
              <span className="eyebrow">ZION ACADÉMIE · ESPACE MEMBRE</span>
              <h1>{isRegistration ? "Créer un compte étudiant" : "Connexion"}</h1>
              <p className="auth-intro">
                {isRegistration
                  ? "Crée ton compte étudiant pour accéder à tes formations."
                  : "Connecte-toi : tu seras redirigé vers le tableau de bord correspondant à ton rôle."}
              </p>
            </div>

            <form className="auth-form" onSubmit={submit}>
              {isRegistration && (
                <div className="auth-name-fields">
                  <div className="auth-field">
                    <label htmlFor="auth-first-name">Prénom</label>
                    <input id="auth-first-name" name="firstName" value={values.firstName} onChange={update} autoComplete="given-name" required placeholder="Entre ton prénom" />
                  </div>
                  <div className="auth-field">
                    <label htmlFor="auth-last-name">Nom</label>
                    <input id="auth-last-name" name="lastName" value={values.lastName} onChange={update} autoComplete="family-name" required placeholder="Entre ton nom" />
                  </div>
                </div>
              )}

              <div className="auth-field">
                <label htmlFor="auth-email">Adresse email</label>
                <input
                  id="auth-email"
                  type="email"
                  name="email"
                  value={values.email}
                  onChange={update}
                  autoComplete="email"
                  required
                  placeholder="Entre ton adresse email"
                />
              </div>
              <div className="auth-field">
                <label htmlFor="auth-password">Mot de passe</label>
                <div className="auth-password-wrap">
                  <input
                    placeholder="Entre ton mot de passe"
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={values.password}
                    onChange={update}
                    autoComplete={isRegistration ? "new-password" : "current-password"}
                    minLength={isRegistration ? 10 : undefined}
                    required
                  />
                  <button
                    className="auth-eye"
                    type="button"
                    aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    onClick={() => setShowPassword((shown) => !shown)}
                  >
                    {showPassword ? (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.5 0 9 7 9 7a14.8 14.8 0 0 1-3.2 4.1M6.2 6.2C3.9 7.8 3 12 3 12s3.5 7 9 7a9.6 9.6 0 0 0 3-.5" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
                {isRegistration && <small>10 caractères minimum, avec une majuscule, une minuscule et un chiffre.</small>}
                {!isRegistration && <small><Link to="/mot-de-passe-oublie">Mot de passe oublié ?</Link></small>}
              </div>

              {sessionExpired && !error && <p className="auth-error" role="status">Ta session a expiré. Reconnecte-toi pour continuer.</p>}
              {error && <p className="auth-error" role="alert">{error}</p>}

              <button className="button button-fill-left button-primary-hover auth-submit" type="submit" disabled={submitting}>
                <span>{submitting ? "Patiente..." : isRegistration ? "Créer mon compte" : "Se connecter"}</span>
              </button>
            </form>

            <p className="auth-switch">
              {isRegistration ? "Tu as déjà un compte ?" : "Tu n'as pas encore de compte ?"}{" "}
              <Link
                to={isRegistration ? "/connexion" : "/inscription"}
                state={location.state?.from ? { from: location.state.from } : undefined}
              >
                {isRegistration ? "Se connecter" : "S'inscrire"}
              </Link>
            </p>
          </div>

          <aside className="auth-image-panel">
            <img
              src={authImage}
              alt="Image d’illustration de l’espace d’inscription Zion Académie"
            />
            <div className="auth-image-overlay">
              <span>ZION ACADÉMIE</span>
              <h2>Apprends aujourd'hui, construis ton avenir.</h2>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
