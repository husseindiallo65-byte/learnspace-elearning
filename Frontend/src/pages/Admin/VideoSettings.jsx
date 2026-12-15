import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, CircleAlert, KeyRound, Link2, PlugZap, Save, Star, Unplug } from "lucide-react";
import {
  disconnectGoogleApi,
  getGoogleAuthUrlApi,
  getVideoSettingsApi,
  saveVideoPlatformApi,
  setDefaultVideoPlatformApi,
  testVideoPlatformApi,
} from "../../utils/apiVideo.js";

const STATE = {
  ready: { label: "Prête", cls: "adm-yes" },
  disabled: { label: "Désactivée", cls: "adm-muted" },
  config_required: { label: "Configuration requise", cls: "adm-no" },
};
const SOURCE = { env: "variable d’environnement", database: "enregistré" };
const DOCS = {
  bigbluebutton: "Utilise l’API officielle (create, join, end, getRecordings). Récupère l’URL et le secret avec « bbb-conf --secret » sur ton serveur.",
  google_meet: "API REST Google Meet + OAuth 2.0. Crée un client OAuth (type « Application Web ») dans Google Cloud, active l’API Google Meet, ajoute l’URI de redirection ci-dessous, puis connecte le compte organisateur.",
  jitsi: "Jitsi n’a pas d’API de création : LearnSpace réserve la salle et délivre un JWT personnel par participant. Nécessite une instance avec authentification JWT (secret HS256) ou JaaS 8x8 (clé privée + Key ID).",
};

function PlatformCard({ platform, onChanged, setNotice, setError }) {
  const [enabled, setEnabled] = useState(platform.enabled);
  const [config, setConfig] = useState(() => Object.fromEntries(platform.config_fields.map((f) => [f.key, f.value])));
  const [secrets, setSecrets] = useState({}); // jamais pré-rempli : vide = conserver la valeur actuelle
  const [busy, setBusy] = useState("");
  const st = STATE[platform.state];

  const run = async (name, fn, success) => {
    setBusy(name); setError(""); setNotice("");
    try { const r = await fn(); if (success) setNotice(typeof success === "function" ? success(r) : success); await onChanged(); return true; }
    catch (e) { setError(`${platform.label} : ${e.message}`); await onChanged(); return false; }
    finally { setBusy(""); }
  };

  const save = (e) => {
    e.preventDefault();
    const payload = { enabled, config, secrets: Object.fromEntries(Object.entries(secrets).filter(([, v]) => v.trim())) };
    run("save", async () => { await saveVideoPlatformApi(platform.platform, payload); setSecrets({}); }, `${platform.label} : paramètres enregistrés.`);
  };
  const clearSecret = (key) => window.confirm("Effacer ce secret enregistré ?")
    && run("clear", () => saveVideoPlatformApi(platform.platform, { secrets: { [key]: null } }), "Secret effacé.");
  const connectGoogle = () => run("google", async () => { window.location.href = (await getGoogleAuthUrlApi()).url; });
  const isGoogle = platform.platform === "google_meet";
  const googleOk = platform.secret_fields.find((f) => f.key === "refresh_token")?.configured;

  return (
    <article className="adm-card">
      <header className="adm-card-head">
        <div><h2>{platform.label} {platform.is_default && <span className="adm-yes" title="Plateforme par défaut"><Star size={14} aria-hidden="true" /> par défaut</span>}</h2><p>{DOCS[platform.platform]}</p></div>
        <span className={st.cls} style={{ fontWeight: 700 }}>{platform.state === "ready" ? <CheckCircle2 size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />} {st.label}</span>
      </header>
      {platform.state === "config_required" && <p className="adm-alert" role="status">Configuration requise — manquant : {platform.missing.join(", ")}.</p>}
      <form className="adm-form" onSubmit={save} autoComplete="off">
        {platform.config_fields.map((f) => (
          <label key={f.key}><span className="adm-muted">{f.label}{f.required ? " *" : ""}{f.source ? ` · ${SOURCE[f.source]}` : ""}</span>
            <input value={config[f.key] || ""} placeholder={f.placeholder} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} />
          </label>
        ))}
        {platform.secret_fields.filter((f) => !f.managed).map((f) => (
          <label key={f.key}><span className="adm-muted"><KeyRound size={12} aria-hidden="true" /> {f.label}{f.required ? " *" : ""} · {f.configured ? `✔ configuré (${SOURCE[f.source]}, masqué)` : "non configuré"}</span>
            {f.key === "private_key"
              ? <textarea rows={3} value={secrets[f.key] || ""} placeholder={f.configured ? "•••••••• (laisser vide pour conserver)" : "-----BEGIN PRIVATE KEY-----"} onChange={(e) => setSecrets({ ...secrets, [f.key]: e.target.value })} autoComplete="off" />
              : <input type="password" value={secrets[f.key] || ""} placeholder={f.configured ? "•••••••• (laisser vide pour conserver)" : ""} onChange={(e) => setSecrets({ ...secrets, [f.key]: e.target.value })} autoComplete="new-password" />}
            {f.configured && f.source === "database" && <button type="button" className="adm-btn is-danger" onClick={() => clearSecret(f.key)} style={{ marginTop: 6 }}>Effacer ce secret</button>}
          </label>
        ))}
        {isGoogle && (
          <div style={{ gridColumn: "1 / -1" }}>
            <p className="adm-muted" style={{ marginBottom: 8 }}>Compte Google : {googleOk ? "✔ connecté (jeton conservé chiffré, masqué)" : "non connecté"}</p>
            <button type="button" className="adm-btn" onClick={connectGoogle} disabled={Boolean(busy)}><Link2 size={14} aria-hidden="true" /> {googleOk ? "Reconnecter Google Meet" : "Connecter Google Meet"}</button>{" "}
            {googleOk && <button type="button" className="adm-btn is-danger" onClick={() => window.confirm("Déconnecter le compte Google ?") && run("gdis", disconnectGoogleApi, "Compte Google déconnecté.")}><Unplug size={14} aria-hidden="true" /> Déconnecter</button>}
          </div>
        )}
        <label style={{ display: "flex", gap: 8, alignItems: "center", gridColumn: "1 / -1" }}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Activer cette plateforme (proposée aux formateurs)
        </label>
        <div style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button className="adm-btn is-primary" type="submit" disabled={Boolean(busy)}><Save size={14} aria-hidden="true" /> {busy === "save" ? "Enregistrement…" : "Enregistrer"}</button>
          <button className="adm-btn" type="button" disabled={Boolean(busy) || platform.missing.length > 0} onClick={() => run("test", () => testVideoPlatformApi(platform.platform), (r) => `${platform.label} : ${r.message}`)}><PlugZap size={14} aria-hidden="true" /> {busy === "test" ? "Test en cours…" : "Tester la connexion"}</button>
          <button className="adm-btn" type="button" disabled={Boolean(busy) || platform.state !== "ready" || platform.is_default} onClick={() => run("default", () => setDefaultVideoPlatformApi(platform.platform), `${platform.label} est la plateforme par défaut.`)}><Star size={14} aria-hidden="true" /> Définir par défaut</button>
        </div>
      </form>
      <p className="adm-muted" style={{ marginTop: 10 }}>
        {platform.last_test_at
          ? <>Dernier test ({new Date(platform.last_test_at).toLocaleString("fr-FR")}) : <b className={platform.last_test_ok ? "adm-yes" : "adm-no"}>{platform.last_test_ok ? "réussi" : "échec"}</b> — {platform.last_test_message}</>
          : "Aucun test effectué."}
      </p>
    </article>
  );
}

export default function VideoSettings() {
  const [platforms, setPlatforms] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [params, setParams] = useSearchParams();

  const load = useCallback(async () => {
    try { setPlatforms((await getVideoSettingsApi()).platforms); }
    catch (e) { setError(e.message); setPlatforms((p) => p || []); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Retour de l'autorisation OAuth Google (?google=ok|error&message=…).
  useEffect(() => {
    const status = params.get("google");
    if (!status) return;
    (status === "ok" ? setNotice : setError)(params.get("message") || "");
    setParams({}, { replace: true });
  }, [params, setParams]);

  return (
    <div className="adm-stack">
      {error && <p className="adm-alert" role="alert">{error}</p>}
      {notice && <p className="adm-notice" role="status">{notice}</p>}
      <article className="adm-card">
        <p className="adm-muted">Les identifiants sont chiffrés côté serveur et ne sont jamais renvoyés au navigateur : un champ secret laissé vide conserve la valeur actuelle. Les variables d’environnement du serveur servent de valeurs par défaut. Aucune réunion n’est simulée : tant qu’une plateforme n’est pas configurée, elle affiche « Configuration requise ».</p>
      </article>
      {platforms === null ? <p className="adm-empty" role="status">Chargement…</p>
        : platforms.map((p) => <PlatformCard key={`${p.platform}-${p.last_test_at}-${p.state}-${p.enabled}`} platform={p} onChanged={load} setNotice={setNotice} setError={setError} />)}
    </div>
  );
}
