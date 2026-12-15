import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Play, Search, X } from "lucide-react";
import { API_ORIGIN, deleteRecordingApi, listReplaysApi, playReplayApi } from "../../utils/apiLive.js";
import RecordingUpload from "./RecordingUpload.jsx";
import { safeHttpUrl } from "../../utils/safeUrl.js";
import { CohortCover } from "../cohorts/cohortUi.jsx";
import { Feedback, REPLAY_PLATFORM_OPTIONS, fmtSeconds, longDate } from "./liveUi.jsx";
import "../cohorts/cohorts.css";
import "./live.css";

const EMPTY = "Aucun enregistrement disponible pour le moment. Le replay sera affiché après le traitement de la séance, si celle-ci a été enregistrée.";

function Player({ replay, player, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const fileSrc = player.type === "file" ? `${API_ORIGIN}${player.path}` : "";
  const embed = player.embeddable ? safeHttpUrl(player.url, { httpsOnly: true }) : "";
  const link = fileSrc ? "" : safeHttpUrl(player.url);
  return (
    <div className="lv-modal" role="dialog" aria-modal="true" aria-label={`Replay : ${replay.title}`} onClick={onClose}>
      <div className="lv-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="co-head">
          <div><h3>{replay.title}</h3><p className="co-sub">{replay.course_title || replay.cohort_name} · {replay.cohort_name} · {longDate(replay.session_date)}</p></div>
          <button className="co-btn is-small" type="button" onClick={onClose} aria-label="Fermer le lecteur"><X size={15} /></button>
        </div>
        {fileSrc ? <video controls controlsList="nodownload" preload="metadata" src={fileSrc} style={{ width: "100%", maxHeight: "70dvh", background: "#000", borderRadius: 10 }} /> : embed ? <iframe title={`Replay ${replay.title}`} src={embed} allow="fullscreen" allowFullScreen referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" /> : (
          <p className="co-note">Ce replay est hébergé sur {replay.platform_label} et ne peut pas être intégré ici. Ouvre le lecteur sécurisé du fournisseur ; ton accès à LearnSpace a été vérifié.</p>
        )}
        {link && <a className="co-btn is-small" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} aria-hidden="true" /> Ouvrir chez {replay.platform_label}</a>}
      </div>
    </div>
  );
}

/** « Mes replays » : enregistrements publiés (BigBlueButton / Google Meet) de toutes les cohortes autorisées. */
export default function Replays({ role = "student" }) {
  const [replays, setReplays] = useState(null);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(null);
  const [current, setCurrent] = useState(null);
  const [f, setF] = useState({ q: "", course: "", cohort: "", teacher: "", platform: "", from: "", to: "" });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const load = useCallback(() => listReplaysApi().then((d) => setReplays(d.replays)).catch((e) => { setError(e.message); setReplays([]); }), []);
  useEffect(() => { load(); }, [load]);
  const staff = role !== "student";
  const remove = async (r) => {
    if (!window.confirm(`Supprimer définitivement l’enregistrement « ${r.title} » ?`)) return;
    try { await deleteRecordingApi(r.id); await load(); } catch (e) { setError(e.message); }
  };

  const all = replays || [];
  const uniq = (key) => [...new Set(all.map((r) => r[key]).filter(Boolean))];
  const shown = useMemo(() => all.filter((r) => {
    const q = f.q.trim().toLowerCase();
    return (!q || [r.title, r.cohort_name, r.course_title, r.teacher_name].some((t) => String(t || "").toLowerCase().includes(q)))
      && (!f.course || r.course_title === f.course) && (!f.cohort || r.cohort_name === f.cohort) && (!f.teacher || r.teacher_name === f.teacher)
      && (!f.platform || r.platform === f.platform) && (!f.from || r.session_date >= f.from) && (!f.to || r.session_date <= f.to);
  }), [all, f]);

  const watch = async (replay) => {
    setOpening(replay.id); setError("");
    try { const player = await playReplayApi(replay.id); setCurrent({ replay, player }); } catch (e) { setError(e.message); } finally { setOpening(null); }
  };

  return (
    <div className="co-root lv-root">
      <Feedback error={error} />
      {staff && <RecordingUpload onDone={load} />}
      {replays === null ? <p className="co-empty" role="status">Chargement des replays…</p> : (
        <>
          <article className="co-card">
            <div className="co-filters lv-filters lv-filters-5">
              <label className="co-field co-search"><span>Recherche</span><Search size={15} aria-hidden="true" /><input type="search" value={f.q} onChange={set("q")} placeholder="Titre, formation, cohorte…" /></label>
              <label className="co-field"><span>Formation</span><select value={f.course} onChange={set("course")}><option value="">Toutes</option>{uniq("course_title").map((v) => <option key={v}>{v}</option>)}</select></label>
              <label className="co-field"><span>Cohorte</span><select value={f.cohort} onChange={set("cohort")}><option value="">Toutes</option>{uniq("cohort_name").map((v) => <option key={v}>{v}</option>)}</select></label>
              <label className="co-field"><span>Formateur</span><select value={f.teacher} onChange={set("teacher")}><option value="">Tous</option>{uniq("teacher_name").map((v) => <option key={v}>{v}</option>)}</select></label>
              <label className="co-field"><span>Plateforme</span><select value={f.platform} onChange={set("platform")}><option value="">Toutes</option>{REPLAY_PLATFORM_OPTIONS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
              <label className="co-field"><span>Du</span><input type="date" value={f.from} onChange={set("from")} /></label>
              <label className="co-field"><span>Au</span><input type="date" value={f.to} onChange={set("to")} /></label>
            </div>
          </article>
          {shown.length ? (
            <div className="lv-grid">
              {shown.map((r) => (
                <article key={r.id} className="co-card lv-replay">
                  <div className="lv-thumb">
                    <CohortCover cohort={{ cover_url: r.cover_url, name: r.cohort_name, type: "permanent" }} />
                    {r.published && <button type="button" className="lv-play" onClick={() => watch(r)} aria-label={`Regarder le replay : ${r.title}`}><span><Play size={22} aria-hidden="true" /></span></button>}
                    {r.duration_seconds ? <span className="lv-dur">{fmtSeconds(r.duration_seconds)}</span> : null}
                  </div>
                  <div className="lv-body">
                    <h4>{r.title}</h4>
                    <p className="co-muted lv-sub">{r.course_title || r.cohort_name} · {r.cohort_name}</p>
                    <div className="co-item-meta">
                      <span>{longDate(r.session_date)}</span>
                      {r.teacher_name && <span>{r.teacher_name}</span>}
                      <span className="co-badge">{r.platform_label}</span>
                      {!r.published && <span className="co-badge lv-rec-processing">En cours de traitement</span>}
                    </div>
                    {r.published
                      ? <button className="co-btn is-primary is-small" type="button" disabled={opening === r.id} onClick={() => watch(r)}><Play size={14} aria-hidden="true" /> {opening === r.id ? "Ouverture…" : "Regarder le replay"}</button>
                      : <p className="co-muted" style={{ margin: 0, fontSize: 12.5 }}>Disponible après le traitement par {r.platform_label}.</p>}
                    {staff && r.source === "upload" && <button className="co-btn is-small is-danger" type="button" onClick={() => remove(r)}>Supprimer l’enregistrement</button>}
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="co-empty"><b>{all.length ? "Aucun replay ne correspond aux filtres" : "Aucun replay"}</b>{all.length ? "Modifie ou réinitialise les filtres." : EMPTY}</p>}
        </>
      )}
      {current && <Player replay={current.replay} player={current.player} onClose={() => setCurrent(null)} />}
    </div>
  );
}
