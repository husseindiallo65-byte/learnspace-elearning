import { useState } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { changePasswordApi, logoutAllApi } from "../utils/apiAuth.js";

/** Changement de mot de passe + fermeture de toutes les sessions (profil de n'importe quel rôle). */
export default function PasswordPanel() {
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => { setValues({ ...values, [key]: e.target.value }); setError(""); };

  async function submit(event) {
    event.preventDefault();
    setError(""); setMessage("");
    if (values.next !== values.confirm) { setError("Les deux nouveaux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    try {
      const data = await changePasswordApi(values.current, values.next);
      setMessage(data.message);
      setValues({ current: "", next: "", confirm: "" });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function closeAll() {
    setError(""); setMessage("");
    try { await logoutAllApi(); localStorage.removeItem("token"); window.location.assign("/connexion"); } catch (e) { setError(e.message); }
  }

  return (
    <form className="panel profile-form" onSubmit={submit} style={{ gridColumn: "1 / -1" }}>
      <div className="profile-form-heading">
        <div className="profile-form-heading-icon"><KeyRound size={19} /></div>
        <div><h2>Sécurité du compte</h2><p>Change ton mot de passe : les autres appareils connectés seront déconnectés.</p></div>
      </div>
      <div className="profile-form-grid">
        <label className="full-field"><span>Mot de passe actuel</span><input type="password" value={values.current} onChange={set("current")} autoComplete="current-password" required /></label>
        <label><span>Nouveau mot de passe</span><input type="password" value={values.next} onChange={set("next")} autoComplete="new-password" minLength={10} required /></label>
        <label><span>Confirmation</span><input type="password" value={values.confirm} onChange={set("confirm")} autoComplete="new-password" minLength={10} required /></label>
      </div>
      <small>10 caractères minimum, avec une majuscule, une minuscule et un chiffre ; sans ton nom ni ton e-mail.</small>
      {error && <p className="form-error" role="alert" style={{ color: "#b3261e", marginTop: 10 }}>{error}</p>}
      {message && <p className="success-message profile-success-message" role="status">{message}</p>}
      <div className="profile-form-footer">
        <button className="profile-save-button" type="button" onClick={closeAll} style={{ background: "transparent", color: "inherit", border: "1px solid currentColor" }}><LogOut size={16} /> Fermer toutes mes sessions</button>
        <button className="profile-save-button" type="submit" disabled={busy}><KeyRound size={16} /> {busy ? "Enregistrement…" : "Changer le mot de passe"}</button>
      </div>
    </form>
  );
}
