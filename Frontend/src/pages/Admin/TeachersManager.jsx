import { useEffect, useState } from "react";
import {
  createTeacherApi,
  deleteTeacherApi,
  importTeachersApi,
  listTeachersApi,
  parseTeachersCsv,
} from "../../utils/apiAdmin.js";

function downloadCredentials(items) {
  const csv = ["nom,email,mot_de_passe_temporaire", ...items.map((t) => `${t.name},${t.email},${t.temporaryPassword || ""}`)].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "professeurs-identifiants.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function TeachersManager({ view = "list" }) {
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [bulk, setBulk] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState([]);
  const [importErrors, setImportErrors] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = () => listTeachersApi().then((data) => setTeachers(data.users || [])).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const reset = () => { setNotice(""); setError(""); setImportErrors([]); setCredentials([]); };

  async function addTeacher(event) {
    event.preventDefault();
    reset();
    setBusy(true);
    try {
      const data = await createTeacherApi({ ...form, password: form.password || undefined });
      setNotice(`Compte professeur créé pour ${data.user.email}.`);
      if (data.temporaryPassword) setCredentials([{ ...data.user, temporaryPassword: data.temporaryPassword }]);
      setForm({ name: "", email: "", password: "" });
      load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function importTeachers(event) {
    event.preventDefault();
    reset();
    const rows = parseTeachersCsv(bulk);
    if (!rows.length) { setError("Aucune ligne à importer."); return; }
    setBusy(true);
    try {
      const data = await importTeachersApi(rows);
      setCredentials((data.created || []).filter((t) => t.temporaryPassword));
      setImportErrors(data.errors || []);
      setNotice(`${(data.created || []).length} compte(s) créé(s), ${(data.errors || []).length} erreur(s).`);
      if ((data.created || []).length) setBulk("");
      load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function readFile(event) {
    const file = event.target.files?.[0];
    if (file) setBulk(await file.text());
    event.target.value = "";
  }

  async function removeTeacher(teacher) {
    if (!window.confirm(`Supprimer le compte de ${teacher.name} ?`)) return;
    reset();
    try { await deleteTeacherApi(teacher.id); load(); } catch (e) { setError(e.message); }
  }

  return (
    <>
      {notice && <p className="admin-feedback is-success" role="status">{notice}</p>}
      {error && <p className="admin-feedback is-error" role="alert">{error}</p>}

      {view === "add" && <>
      <article className="admin-tool-card">
        <h3>Créer un compte professeur</h3>
        <form className="admin-inline-form admin-teacher-form" onSubmit={addTeacher}>
          <label>Nom complet<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label>Mot de passe (facultatif)<input type="text" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Généré automatiquement si vide" /></label>
          <button className="admin-save-button" type="submit" disabled={busy}>Créer</button>
        </form>
      </article>

      <article className="admin-tool-card">
        <h3>Importer des professeurs (CSV)</h3>
        <p className="admin-tool-muted">Une ligne par professeur : <code>nom, email, mot de passe</code> (le mot de passe est facultatif ; séparateur « , » ou « ; »). Envoie un fichier .csv ou colle les lignes.</p>
        <input type="file" accept=".csv,.txt,text/csv" onChange={readFile} aria-label="Fichier CSV" />
        <form className="admin-tool-form" onSubmit={importTeachers}>
          <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"Marie Curie, marie@ecole.com\nPierre Martin; pierre@ecole.com; MotDePasse123"} />
          <button className="admin-save-button" type="submit" disabled={busy || !bulk.trim()}>Importer</button>
        </form>
        {importErrors.length > 0 && (
          <ul className="admin-tool-muted">{importErrors.map((item) => <li key={item.line}>Ligne {item.line} ({item.email || "vide"}) : {item.error}</li>)}</ul>
        )}
      </article>

      {credentials.length > 0 && (
        <article className="admin-tool-card">
          <h3>Mots de passe temporaires</h3>
          <p className="admin-tool-muted">Affichés une seule fois : transmets-les aux professeurs avant de quitter cette page.</p>
          <ul>{credentials.map((t) => <li key={t.id}>{t.email} — <code>{t.temporaryPassword}</code></li>)}</ul>
          <button className="admin-save-button" type="button" onClick={() => downloadCredentials(credentials)}>Télécharger en CSV</button>
        </article>
      )}

      </>}

      {view === "list" && <article className="admin-tool-card">
        <h3>Professeurs ({teachers.length})</h3>
        <div className="admin-category-list">
          {teachers.map((t) => (
            <div key={t.id}><span>{t.name} — {t.email}</span><button className="admin-danger-button" type="button" onClick={() => removeTeacher(t)}>Supprimer</button></div>
          ))}
          {!teachers.length && <small>Aucun professeur pour le moment.</small>}
        </div>
      </article>}
    </>
  );
}
