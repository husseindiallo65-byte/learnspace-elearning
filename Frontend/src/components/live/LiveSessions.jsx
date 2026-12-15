import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, ExternalLink, GraduationCap, RefreshCw, UserRound, Video } from "lucide-react";
import { getJoinLinkApi, startMeetingApi } from "../../utils/apiVideo.js";
import { listLiveSessionsApi, syncRecordingsApi } from "../../utils/apiLive.js";
import { CohortCover } from "../cohorts/cohortUi.jsx";
import {
  Countdown, Feedback, PLATFORM_OPTIONS, RECORDING_STATUS, SESSION_STATUS, fmtDuration, fmtTime, longDate, startOf,
} from "./liveUi.jsx";
import "../cohorts/cohorts.css";
import "./live.css";

const TABS = [["live", "En cours"], ["scheduled", "Programmées"], ["ended", "Terminées"], ["cancelled", "Annulées"]];
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function SessionCard({ session, role, cohortPath, onJoin, onSync, busy }) {
  const [open, setOpen] = useState(false);
  const staff = role !== "student";
  const cohort = { cover_url: session.cover_url, name: session.cohort_name, type: "permanent" };
  return (
    <article className={`co-card lv-card is-${session.status}`}>
      <div className="lv-thumb"><CohortCover cohort={cohort} /></div>
      <div className="lv-body">
        <div className="co-item-head">
          <h4>{session.title}</h4>
          <span className={`co-badge lv-st-${session.status}`}>{session.status === "live" && <i className="lv-dot" aria-hidden="true" />}{SESSION_STATUS[session.status]}</span>
          <span className="co-badge">{session.platform_label}</span>
        </div>
        <p className="co-muted lv-sub"><GraduationCap size={13} aria-hidden="true" /> {session.course_title || session.cohort_name} · {session.cohort_name}</p>
        <div className="co-item-meta">
          <span><CalendarDays size={13} aria-hidden="true" /> {longDate(session.session_date)}</span>
          <span><Clock size={13} aria-hidden="true" /> {fmtTime(session)} ({fmtDuration(session.duration_minutes)})</span>
          {session.teacher_name && <span><UserRound size={13} aria-hidden="true" /> {session.teacher_name}</span>}
          {session.status === "scheduled" && <Countdown session={session} />}
        </div>
        {staff && (
          <div className="co-item-meta">
            <span className={`co-badge lv-rec-${session.recording_status}`}>{RECORDING_STATUS[session.recording_status]}</span>
            {session.recordings_error && <span className="lv-error">Erreur d’intégration : {session.recordings_error}</span>}
          </div>
        )}
        <div className="co-actions">
          {session.can_join && <button className="co-btn is-primary is-small" type="button" disabled={busy} onClick={() => onJoin(session)}><Video size={14} aria-hidden="true" /> {staff ? (session.status === "live" ? "Rejoindre (modérateur)" : "Démarrer") : "Rejoindre"}</button>}
          <button className="co-btn is-small" type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>Voir les détails</button>
          {staff && session.status !== "cancelled" && <button className="co-btn is-small" type="button" disabled={busy} onClick={() => onSync(session)}><RefreshCw size={13} aria-hidden="true" /> Vérifier l’enregistrement</button>}
        </div>
        {open && (
          <div className="lv-details">
            {session.description ? <p>{session.description}</p> : <p className="co-muted">Aucune description.</p>}
            <dl>
              <div><dt>Formation</dt><dd>{session.course_title || "—"}</dd></div>
              <div><dt>Cohorte</dt><dd>{session.cohort_name}</dd></div>
              <div><dt>Formateur</dt><dd>{session.teacher_name || "—"}</dd></div>
              <div><dt>Plateforme</dt><dd>{session.platform_label}</dd></div>
              <div><dt>Statut</dt><dd>{SESSION_STATUS[session.status]}</dd></div>
            </dl>
            {cohortPath && <Link className="co-btn is-small" to={`${cohortPath}/${session.cohort_id}`}><ExternalLink size={13} aria-hidden="true" /> Ouvrir la cohorte</Link>}
          </div>
        )}
      </div>
    </article>
  );
}

function MiniCalendar({ sessions }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const byDay = useMemo(() => {
    const m = new Map();
    for (const s of sessions) { if (s.status === "cancelled") continue; if (!m.has(s.session_date)) m.set(s.session_date, []); m.get(s.session_date).push(s); }
    return m;
  }, [sessions]);
  const first = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => { const d = i - first + 1; return d >= 1 && d <= days ? ymd(new Date(month.getFullYear(), month.getMonth(), d)) : null; });
  const today = ymd(new Date());
  const shift = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  return (
    <article className="co-card">
      <div className="co-head">
        <h3 style={{ textTransform: "capitalize" }}>{month.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</h3>
        <div className="co-actions">
          <button type="button" className="co-btn is-small" onClick={() => shift(-1)} aria-label="Mois précédent"><ChevronLeft size={15} /></button>
          <button type="button" className="co-btn is-small" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Aujourd’hui</button>
          <button type="button" className="co-btn is-small" onClick={() => shift(1)} aria-label="Mois suivant"><ChevronRight size={15} /></button>
        </div>
      </div>
      <div className="co-cal" role="grid" aria-label="Calendrier des séances en direct">
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => <span className="co-cal-h" key={d}>{d}</span>)}
        {cells.map((date, i) => (
          <div key={i} className={`co-cal-day${date ? "" : " is-off"}${date === today ? " is-today" : ""}`}>
            {date && <b>{Number(date.slice(8))}</b>}
            {(byDay.get(date) || []).slice(0, 3).map((s) => <span key={s.id} className="co-cal-ev" title={`${s.title} — ${fmtTime(s)}`}>{s.start_time ? `${s.start_time} ` : ""}{s.title}</span>)}
          </div>
        ))}
      </div>
    </article>
  );
}

/**
 * « Mes séances en direct » (étudiant), « Mes séances » (formateur) et « Gestion des séances vidéo » (administrateur).
 * Les séances viennent de /api/live/sessions : le serveur ne renvoie que ce que l'utilisateur a le droit de voir.
 */
export default function LiveSessions({ role = "student", cohortPath }) {
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [course, setCourse] = useState("");
  const [platform, setPlatform] = useState("");

  const load = useCallback(() => listLiveSessionsApi().then((d) => { setSessions(d.sessions); setError(""); }).catch((e) => { setError(e.message); setSessions([]); }), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const join = async (session) => {
    setBusy(true); setError(""); setNotice("");
    const win = window.open("", "_blank");
    try {
      const { url } = await (role === "student" ? getJoinLinkApi : startMeetingApi)(session.id);
      if (win) { win.opener = null; win.location.href = url; } else window.location.href = url;
      load();
    } catch (e) { if (win) win.close(); setError(e.message); } finally { setBusy(false); }
  };
  const sync = async (session) => {
    setBusy(true); setError(""); setNotice("");
    try { await syncRecordingsApi(session.id); setNotice("Disponibilité de l’enregistrement vérifiée."); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const all = sessions || [];
  const cohorts = [...new Map(all.map((s) => [s.cohort_id, s.cohort_name])).entries()];
  const courses = [...new Set(all.map((s) => s.course_title).filter(Boolean))];
  const filtered = all.filter((s) => (!cohortId || String(s.cohort_id) === cohortId) && (!course || s.course_title === course) && (!platform || s.platform === platform));
  const count = (st) => filtered.filter((s) => s.status === st).length;
  const defaultTab = count("live") ? "live" : count("scheduled") ? "scheduled" : count("ended") ? "ended" : "scheduled";
  const active = tab || defaultTab;
  const shown = filtered.filter((s) => s.status === active)
    .sort((a, b) => (active === "ended" || active === "cancelled" ? startOf(b) - startOf(a) : startOf(a) - startOf(b)));
  const live = filtered.filter((s) => s.status === "live");
  const labels = { student: "Aucune séance en direct pour le moment. Elles apparaîtront ici dès qu’un formateur en programmera dans tes cohortes.", teacher: "Aucune séance vidéo dans tes cohortes.", admin: "Aucune séance vidéo (BigBlueButton / Google Meet) n’est enregistrée." };

  return (
    <div className="co-root lv-root">
      <Feedback error={error} notice={notice} />
      {sessions === null ? <p className="co-empty" role="status">Chargement des séances…</p> : (
        <>
          {role === "admin" && (
            <div className="co-kpis">
              <div className="co-kpi"><span>Séances vidéo</span><b>{all.length}</b></div>
              <div className="co-kpi"><span>En cours</span><b>{all.filter((s) => s.status === "live").length}</b></div>
              <div className="co-kpi"><span>Replays disponibles</span><b>{all.filter((s) => s.recording_status === "available").length}</b></div>
              <div className="co-kpi"><span>Erreurs d’intégration</span><b>{all.filter((s) => s.recordings_error).length}</b></div>
            </div>
          )}
          {live.length > 0 && (
            <section aria-label="Séances en cours" className="lv-livebox">
              <h3><i className="lv-dot" aria-hidden="true" /> En ce moment</h3>
              {live.map((s) => <SessionCard key={s.id} session={s} role={role} cohortPath={cohortPath} onJoin={join} onSync={sync} busy={busy} />)}
            </section>
          )}
          <article className="co-card">
            <div className="co-filters lv-filters">
              <label className="co-field"><span>Cohorte</span>
                <select value={cohortId} onChange={(e) => setCohortId(e.target.value)}><option value="">Toutes</option>{cohorts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
              </label>
              <label className="co-field"><span>Formation</span>
                <select value={course} onChange={(e) => setCourse(e.target.value)}><option value="">Toutes</option>{courses.map((c) => <option key={c} value={c}>{c}</option>)}</select>
              </label>
              <label className="co-field"><span>Plateforme</span>
                <select value={platform} onChange={(e) => setPlatform(e.target.value)}><option value="">Toutes</option>{PLATFORM_OPTIONS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
              </label>
            </div>
          </article>
          <div className="co-tabs" role="tablist">
            {TABS.filter(([id]) => id !== "cancelled" || count("cancelled") > 0).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={active === id} className={`co-tab${active === id ? " is-active" : ""}`} onClick={() => setTab(id)}>{label}<span className="co-count">{count(id)}</span></button>
            ))}
          </div>
          {shown.length ? <div className="lv-list">{shown.map((s) => <SessionCard key={s.id} session={s} role={role} cohortPath={cohortPath} onJoin={join} onSync={sync} busy={busy} />)}</div>
            : <p className="co-empty"><b>{all.length ? "Aucune séance dans cette catégorie" : "Aucune séance"}</b>{all.length ? "Change de filtre ou d’onglet." : labels[role]}</p>}
          <MiniCalendar sessions={filtered} />
        </>
      )}
    </div>
  );
}
