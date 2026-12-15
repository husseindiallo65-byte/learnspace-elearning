import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { forgotPasswordApi, resetPasswordApi, verifyEmailApi } from "../../utils/apiAuth.js";
import "./Auth.css";

function Shell({ title, intro, children }) {
  return (
    <section className="page-section auth-page">
      <div className="container auth-container">
        <div className="panel auth-card" style={{ maxWidth: 520, margin: "0 auto" }}>
          <div className="auth-form-panel">
            <div className="auth-heading">
              <span className="eyebrow">ZION ACADÉMIE · ESPACE MEMBRE</span>
              <h1>{title}</h1>
              {intro && <p className="auth-intro">{intro}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError(""); setBusy(true);
    try { await forgotPasswordApi(email); setDone(true); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <Shell title="Mot de passe oublié" intro="Saisis ton adresse e-mail : si un compte existe, tu recevras un lien valable 30 minutes.">
      {done ? (
        <p className="auth-intro" role="status">Si un compte correspond à cette adresse, un lien de réinitialisation vient d’être envoyé. Pense à vérifier tes courriers indésirables.</p>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <div className="auth-field">
            <label htmlFor="fp-email">Adresse e-mail</label>
            <input id="fp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} />
          </div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-fill-left button-primary-hover auth-submit" type="submit" disabled={busy}><span>{busy ? "Envoi…" : "Envoyer le lien"}</span></button>
        </form>
      )}
      <p className="auth-intro" style={{ marginTop: 16 }}><Link to="/connexion">Retour à la connexion</Link></p>
    </Shell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  // Le jeton est retiré de la barre d'adresse (historique, copier-coller, en-tête Referer).
  useEffect(() => { if (params.get("token")) window.history.replaceState(null, "", "/reinitialiser-mot-de-passe"); }, [params]);
  async function submit(event) {
    event.preventDefault();
    setError("");
    if (password !== confirm) { setError("Les deux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    try { await resetPasswordApi(token, password); setDone(true); setTimeout(() => navigate("/connexion"), 2500); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <Shell title="Nouveau mot de passe" intro="Choisis un mot de passe solide : 10 caractères minimum, avec une majuscule, une minuscule et un chiffre.">
      {done ? <p className="auth-intro" role="status">Mot de passe réinitialisé. Redirection vers la connexion…</p> : (
        <form className="auth-form" onSubmit={submit}>
          {!token && <p className="auth-error" role="alert">Lien manquant : ouvre le lien reçu par e-mail.</p>}
          <div className="auth-field"><label htmlFor="rp-pass">Nouveau mot de passe</label><input id="rp-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={10} required /></div>
          <div className="auth-field"><label htmlFor="rp-conf">Confirmation</label><input id="rp-conf" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={10} required /></div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-fill-left button-primary-hover auth-submit" type="submit" disabled={busy || !token}><span>{busy ? "Enregistrement…" : "Réinitialiser"}</span></button>
        </form>
      )}
    </Shell>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ status: "loading", message: "" });
  useEffect(() => {
    const token = params.get("token");
    if (!token) { setState({ status: "error", message: "Lien incomplet." }); return; }
    window.history.replaceState(null, "", "/verifier-email");
    verifyEmailApi(token).then((d) => setState({ status: "ok", message: d.message })).catch((e) => setState({ status: "error", message: e.message }));
  }, [params]);
  return (
    <Shell title="Confirmation de l’adresse e-mail">
      <p className={state.status === "error" ? "auth-error" : "auth-intro"} role="status">{state.status === "loading" ? "Vérification…" : state.message}</p>
      <p className="auth-intro"><Link to="/connexion">Aller à la connexion</Link></p>
    </Shell>
  );
}
