import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { listLiveSessionsApi, uploadRecordingApi } from "../../utils/apiLive.js";
import { Feedback, longDate } from "./liveUi.jsx";

const MAX_MB = 2048;

// Durée lue par le navigateur dans les métadonnées de la vidéo (information d'affichage uniquement).
const readDuration = (file) => new Promise((resolve) => {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.preload = "metadata";
  v.onloadedmetadata = () => { resolve(Number.isFinite(v.duration) ? v.duration : 0); URL.revokeObjectURL(url); };
  v.onerror = () => { resolve(0); URL.revokeObjectURL(url); };
  v.src = url;
});

/** Importer un enregistrement vidéo et le rattacher à une séance (pour les séances sans API : Jitsi, lien externe, autre outil). */
export default function RecordingUpload({ onDone }) {
  const [sessions, setSessions] = useState(null);
  const [sessionId, setSessionId] = useState("");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const input = useRef(null);

  useEffect(() => { listLiveSessionsApi({ all: 1 }).then((d) => setSessions(d.sessions.filter((s) => s.status !== "cancelled"))).catch((e) => { setError(e.message); setSessions([]); }); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setNotice("");
    if (!sessionId) return setError("Choisis la séance à laquelle rattacher l’enregistrement.");
    if (!file) return setError("Choisis un fichier vidéo (MP4 ou WebM).");
    if (!/\.(mp4|m4v|webm)$/i.test(file.name)) return setError("Format refusé : seuls les fichiers MP4 et WebM sont acceptés.");
    if (file.size > MAX_MB * 1048576) return setError(`Fichier trop volumineux (${MAX_MB} Mo maximum).`);
    setProgress(0);
    try {
      const durationSeconds = await readDuration(file);
      await uploadRecordingApi(sessionId, { file, title: title.trim(), durationSeconds }, setProgress);
      setNotice("Enregistrement importé : il est disponible pour les étudiants de la cohorte.");
      setFile(null); setTitle(""); if (input.current) input.current.value = "";
      onDone?.();
    } catch (err) { setError(err.message); } finally { setProgress(null); }
  };

  return (
    <article className="co-card">
      <div className="co-head"><div><h3>Importer un enregistrement</h3>
        <p className="co-sub">Pour les séances sans enregistrement automatique (Jitsi, lien externe…). MP4 ou WebM, {MAX_MB / 1024} Go maximum. Seuls les étudiants confirmés de la cohorte pourront le regarder.</p></div></div>
      <Feedback error={error} notice={notice} />
      <form className="co-form" onSubmit={submit}>
        <label className="co-field is-wide"><span>Séance</span>
          <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} required disabled={sessions === null}>
            <option value="">{sessions === null ? "Chargement…" : "Choisir une séance"}</option>
            {(sessions || []).map((s) => <option key={s.id} value={s.id}>{s.cohort_name} — {s.title} ({longDate(s.session_date)}, {s.platform_label})</option>)}
          </select>
        </label>
        <label className="co-field"><span>Titre du replay (facultatif)</span><input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Par défaut : titre de la séance" /></label>
        <label className="co-field"><span>Fichier vidéo</span><input ref={input} type="file" accept=".mp4,.m4v,.webm,video/mp4,video/webm" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
        <div className="co-actions">
          <button className="co-btn is-primary" type="submit" disabled={progress !== null}><Upload size={15} aria-hidden="true" /> {progress === null ? "Importer l’enregistrement" : `Envoi… ${progress} %`}</button>
        </div>
        {progress !== null && <div className="co-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></div>}
      </form>
    </article>
  );
}
