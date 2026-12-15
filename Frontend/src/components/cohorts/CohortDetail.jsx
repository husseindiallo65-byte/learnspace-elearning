import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BookOpen, CalendarDays, Check, ExternalLink, FileText, Megaphone, Pencil, Plus, Search, Trash2, Video, X } from "lucide-react";
import {
  addCohortStudentApi,
  setEnrollmentStatusApi,
  createAnnouncementApi,
  createResourceApi,
  createSessionApi,
  deleteAnnouncementApi,
  deleteResourceApi,
  cancelSessionApi,
  deleteSessionApi,
  getCohortApi,
  removeCohortStudentApi,
  setCohortProgressApi,
} from "../../utils/apiCohorts.js";
import { endMeetingApi, getJoinLinkApi, getRecordingsApi, listAvailableVideoPlatformsApi, startMeetingApi, syncMeetingApi } from "../../utils/apiVideo.js";
import {
  Bar, CohortCover, EnrollBadge, JOIN_MODE_LABELS, Person, RESOURCE_TYPES, SESSION_TYPES, StatusBadge, TypeBadge,
  fmtPrice, teachersLabel,
  fmtDate, fmtDateTime, fmtLongDate, periodLabel, registrationLabel, todayIso,
} from "./cohortUi.jsx";
import "./cohorts.css";

const TABS = [
  { id: "apercu", label: "Aperçu" },
  { id: "etudiants", label: "Étudiants" },
  { id: "seances", label: "Séances" },
  { id: "annonces", label: "Annonces" },
  { id: "ressources", label: "Cours et devoirs" },
];

const emptySession = { title: "", description: "", type: "live", session_date: "", start_time: "", end_time: "", video_url: "", video_platform: "" };
const emptyAnnouncement = { title: "", content: "" };
const emptyResource = { type: "cours", title: "", description: "", url: "", due_date: "" };

/**
 * Page détaillée d'une cohorte, partagée par les trois espaces.
 * role : "admin" (gestion complète), "teacher" (gestion pédagogique de ses cohortes), "student" (consultation).
 * candidates : étudiants que l'administrateur peut inscrire (utilisateurs STUDENT).
 */
export default function CohortDetail({ id, role, candidates = [], onBack, onEdit }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("apercu");

  const load = useCallback(() => getCohortApi(id).then(setDetail).catch((e) => setError(e.message)), [id]);
  useEffect(() => { setDetail(null); setError(""); load(); }, [load]);

  const act = async (fn, success) => {
    setError(""); setNotice("");
    try { await fn(); if (success) setNotice(success); await load(); return true; }
    catch (e) { setError(e.message); return false; }
  };

  if (error && !detail) {
    return <div className="co-root"><p className="co-alert is-error" role="alert">{error}</p>{onBack && <button className="co-btn" onClick={onBack}><ArrowLeft size={15} /> Retour</button>}</div>;
  }
  if (!detail) return <div className="co-root"><p className="co-empty" role="status">Chargement de la cohorte…</p></div>;

  const { cohort, canManage } = detail;
  const reg = registrationLabel(cohort);

  return (
    <div className="co-root">
      <CohortCover cohort={cohort} className="is-wide" />
      <div className="co-head" style={{ marginBottom: 0 }}>
        <div>
          {onBack && <button className="co-btn is-small" type="button" onClick={onBack} style={{ marginBottom: 10 }}><ArrowLeft size={14} aria-hidden="true" /> Toutes les cohortes</button>}
          <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-.02em" }}>{cohort.name}</h2>
          <div className="co-cohort-top" style={{ marginTop: 8 }}>
            <TypeBadge type={cohort.type} /><StatusBadge status={cohort.display_status || cohort.status} />
            <span className={`co-badge ${reg.ok ? "is-ok" : "is-closed"}`}>{reg.text}</span>
          </div>
        </div>
        <div className="co-cohort-actions">
          {cohort.course_key && <Link className="co-btn" to={`/course/${cohort.course_key}`}><BookOpen size={14} aria-hidden="true" /> Ouvrir la formation</Link>}
          {role === "admin" && onEdit && <button className="co-btn" type="button" onClick={() => onEdit(cohort)}><Pencil size={14} aria-hidden="true" /> Modifier</button>}
        </div>
      </div>

      {notice && <p className="co-alert is-success" role="status">{notice}</p>}
      {error && <p className="co-alert is-error" role="alert">{error}</p>}

      <div className="co-tabs" role="tablist" aria-label="Sections de la cohorte">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`co-tab ${tab === t.id ? "is-active" : ""}`} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>

      {tab === "apercu" && <Overview detail={detail} role={role} />}
      {tab === "etudiants" && (canManage
        ? <StudentsManager detail={detail} role={role} candidates={candidates} act={act} />
        : <Members detail={detail} />)}
      {tab === "seances" && <Sessions detail={detail} canManage={canManage} act={act} />}
      {tab === "annonces" && <Announcements detail={detail} canManage={canManage} act={act} />}
      {tab === "ressources" && <Resources detail={detail} canManage={canManage} act={act} />}
    </div>
  );
}

/* ---------- Aperçu ---------- */

function Overview({ detail, role }) {
  const { cohort, students = [], sessions, me } = detail;
  const active = students.filter((s) => s.status === "confirmee");
  const withProgress = active.filter((s) => s.progress !== null && s.progress !== undefined);
  const avg = withProgress.length ? Math.round(withProgress.reduce((a, s) => a + s.progress, 0) / withProgress.length) : null;
  const quizzes = active.filter((s) => s.quiz_avg !== null);
  const quizAvg = quizzes.length ? Math.round(quizzes.reduce((a, s) => a + s.quiz_avg, 0) / quizzes.length) : null;
  const next = sessions.find((s) => s.session_date >= todayIso());
  const reg = registrationLabel(cohort);

  return (
    <>
      {cohort.type === "permanent" && <p className="co-note">Groupe permanent : aucune date de fin définie. Chacun progresse à son rythme et de nouveaux étudiants peuvent rejoindre le groupe tant que les inscriptions sont ouvertes.</p>}
      {cohort.description && <article className="co-card"><h3>Présentation</h3><p className="co-muted" style={{ marginTop: 8, lineHeight: 1.6, whiteSpace: "pre-line" }}>{cohort.description}</p></article>}
      {cohort.program && (
        <article className="co-card"><h3 style={{ marginBottom: 10 }}>Programme</h3>
          <ul className="co-program">{cohort.program.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>
        </article>
      )}
      <article className="co-card">
        <h3 style={{ marginBottom: 12 }}>Informations</h3>
        <div className="co-facts">
          <div className="co-fact"><span>Formation</span><b>{cohort.course_title || "—"}</b></div>
          <div className="co-fact"><span>Formateur</span><b>{teachersLabel(cohort)}</b></div>
          <div className="co-fact"><span>Type</span><b>{cohort.type === "permanent" ? "Permanente (sans date de fin)" : "Durée déterminée"}</b></div>
          <div className="co-fact"><span>Période</span><b>{periodLabel(cohort)}</b></div>
          <div className="co-fact"><span>Étudiants</span><b>{cohort.student_count} / {cohort.capacity} ({cohort.places_left} place{cohort.places_left > 1 ? "s" : ""} libre{cohort.places_left > 1 ? "s" : ""})</b></div>
          <div className="co-fact"><span>Accès</span><b>{fmtPrice(cohort.price)} · {cohort.price > 0 ? "validation après paiement" : JOIN_MODE_LABELS[cohort.join_mode]}</b></div>
          <div className="co-fact"><span>Inscriptions</span><b>{reg.text}{cohort.auto_close_registrations && cohort.registration_deadline ? ` · fermeture auto le ${fmtDate(cohort.registration_deadline)}` : ""}</b></div>
        </div>
      </article>

      {role === "student" ? (
        <article className="co-card">
          <h3 style={{ marginBottom: 12 }}>Ma progression</h3>
          {me?.progress === null || me?.progress === undefined
            ? <p className="co-muted">Ta progression n’a pas encore été renseignée par ton formateur.</p>
            : <div className="co-progress"><b>{me.progress} %</b><Bar value={me.progress} /></div>}
          {me?.note && <p className="co-muted" style={{ marginTop: 10 }}>Remarque du formateur : {me.note}</p>}
          <p className="co-muted" style={{ marginTop: 10 }}>
            {me?.quiz_count ? `Quiz de la formation : ${me.quiz_count} passé(s), moyenne ${me.quiz_avg} %.` : "Aucun quiz de la formation passé pour le moment."}
          </p>
        </article>
      ) : (
        <div className="co-kpis">
          <div className="co-kpi"><span>Étudiants inscrits</span><b>{active.length}</b></div>
          <div className="co-kpi"><span>Demandes en attente</span><b>{students.filter((s) => s.status === "en_attente").length}</b></div>
          <div className="co-kpi"><span>Progression moyenne</span><b>{avg === null ? "—" : `${avg} %`}</b></div>
          <div className="co-kpi"><span>Moyenne aux quiz</span><b>{quizAvg === null ? "—" : `${quizAvg} %`}</b></div>
          <div className="co-kpi"><span>Séances programmées</span><b>{sessions.length}</b></div>
        </div>
      )}

      <article className="co-card">
        <h3 style={{ marginBottom: 12 }}>Prochaine séance</h3>
        {next ? <SessionItem session={next} /> : <p className="co-muted">Aucune séance à venir.</p>}
      </article>
    </>
  );
}

/* ---------- Étudiants ---------- */

function Members({ detail }) {
  const members = detail.members || [];
  return (
    <article className="co-card">
      <div className="co-head"><div><h3>Membres de la cohorte</h3><p className="co-sub">{members.length} étudiant(s) — seuls les noms sont visibles.</p></div></div>
      {members.length ? <div className="co-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>{members.map((m) => <Person key={m.id} name={m.name} avatar={m.avatar} />)}</div>
        : <p className="co-empty">Aucun membre.</p>}
    </article>
  );
}

function ProgressEditor({ student, cohortId, act }) {
  const [value, setValue] = useState(student.progress ?? 0);
  const [note, setNote] = useState(student.note || "");
  useEffect(() => { setValue(student.progress ?? 0); setNote(student.note || ""); }, [student.progress, student.note]);
  return (
    <div className="co-inline" style={{ alignItems: "end" }}>
      <label className="co-field" style={{ flex: "0 0 110px" }}><span>Progression (%)</span>
        <input type="number" min="0" max="100" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <label className="co-field"><span>Remarque</span><input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Facultatif" /></label>
      <button className="co-btn is-primary is-small" type="button" onClick={() => act(() => setCohortProgressApi(cohortId, student.id, Number(value), note), "Progression enregistrée.")}>Enregistrer</button>
    </div>
  );
}

function StudentsManager({ detail, role, candidates, act }) {
  const { cohort, students } = detail;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("confirmee");
  const [open, setOpen] = useState(null);
  const [pick, setPick] = useState("");

  const enrolledIds = new Set(students.filter((s) => ["confirmee", "en_attente"].includes(s.status)).map((s) => s.id));
  const pending = students.filter((s) => s.status === "en_attente");
  const available = candidates.filter((c) => !enrolledIds.has(c.id));
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => (filter === "tous" || s.status === filter) && (!q || `${s.name} ${s.email}`.toLowerCase().includes(q)));
  }, [students, query, filter]);

  return (
    <>
      {role === "admin" && (
        <article className="co-card">
          <h3 style={{ marginBottom: 12 }}>Inscrire un étudiant</h3>
          <div className="co-inline">
            <label className="co-field"><span>Étudiant</span>
              <select value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Choisir un étudiant…</option>
                {available.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.email}</option>)}
              </select>
            </label>
            <button className="co-btn is-primary" type="button" disabled={!pick || cohort.places_left === 0}
              onClick={async () => { if (await act(() => addCohortStudentApi(cohort.id, Number(pick)), "Étudiant inscrit.")) setPick(""); }}>
              <Plus size={15} aria-hidden="true" /> Inscrire
            </button>
          </div>
          {cohort.places_left === 0 && <p className="co-sub" style={{ marginTop: 8 }}>La capacité maximale est atteinte.</p>}
          {!available.length && <p className="co-sub" style={{ marginTop: 8 }}>Tous les étudiants de la plateforme sont déjà inscrits.</p>}
        </article>
      )}

      {role === "admin" && pending.length > 0 && (
        <div className="co-requests" role="status">
          <span>{pending.length} demande{pending.length > 1 ? "s" : ""} d’inscription en attente</span>
          <button type="button" className="co-btn is-small" onClick={() => setFilter("en_attente")}>Voir les demandes</button>
        </div>
      )}
      <article className="co-card">
        <div className="co-head">
          <div><h3>Étudiants ({students.filter((s) => s.status === "confirmee").length})</h3><p className="co-sub">Progression saisie par le formateur et résultats aux quiz de la formation.</p></div>
          <div className="co-inline" style={{ alignItems: "center" }}>
            <label className="co-field co-search" style={{ minWidth: 210 }}><span className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden" }}>Rechercher</span>
              <Search size={15} aria-hidden="true" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un étudiant…" aria-label="Rechercher un étudiant" />
            </label>
            <select className="co-btn" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer par statut">
              <option value="confirmee">Confirmés</option><option value="en_attente">En attente</option><option value="refusee">Refusés</option><option value="annulee">Annulés</option><option value="tous">Tous</option>
            </select>
          </div>
        </div>
        {visible.length ? (
          <div className="co-table-wrap">
            <table className="co-table">
              <thead><tr><th>Étudiant</th><th>Inscrit le</th><th>Progression</th><th>Quiz</th><th>Statut</th><th /></tr></thead>
              <tbody>
                {visible.map((s) => (
                  <Fragment key={s.id}>
                    <tr>
                      <td data-label="Étudiant"><Person name={s.name} email={s.email} avatar={s.avatar} /></td>
                      <td data-label="Inscrit le">{fmtDate(s.enrolled_at)}</td>
                      <td data-label="Progression">{s.progress === null || s.progress === undefined ? <span className="co-muted">Non renseignée</span> : <div className="co-progress"><b>{s.progress} %</b><Bar value={s.progress} /></div>}</td>
                      <td data-label="Quiz">{s.quiz_count ? `${s.quiz_avg} % (${s.quiz_count})` : <span className="co-muted">—</span>}</td>
                      <td data-label="Statut"><EnrollBadge status={s.status} /></td>
                      <td data-label="">
                        <div className="co-inline" style={{ justifyContent: "flex-end", gap: 6 }}>
                          {s.status === "confirmee" && <button className="co-btn is-small" type="button" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>Profil</button>}
                          {role === "admin" && s.status === "en_attente" && (
                            <>
                              <button className="co-btn is-small is-primary" type="button" onClick={() => act(() => setEnrollmentStatusApi(cohort.id, s.id, "confirmee"), "Inscription validée.")}><Check size={13} aria-hidden="true" /> Valider</button>
                              <button className="co-btn is-small is-danger" type="button" onClick={() => act(() => setEnrollmentStatusApi(cohort.id, s.id, "refusee"), "Demande refusée.")}><X size={13} aria-hidden="true" /> Refuser</button>
                            </>
                          )}
                          {role === "admin" && ["refusee", "annulee"].includes(s.status) && (
                            <button className="co-btn is-small" type="button" onClick={() => act(() => setEnrollmentStatusApi(cohort.id, s.id, "confirmee"), "Inscription confirmée.")}>Confirmer</button>
                          )}
                          {role === "admin" && s.status === "confirmee" && (
                            <button className="co-btn is-small is-danger" type="button" aria-label={`Retirer ${s.name}`}
                              onClick={() => window.confirm(`Retirer ${s.name} de la cohorte ?`) && act(() => removeCohortStudentApi(cohort.id, s.id), "Étudiant retiré.")}>
                              <Trash2 size={13} aria-hidden="true" /> Retirer
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {open === s.id && (
                      <tr className="co-details-row"><td colSpan={6}>
                        <ProgressEditor student={s} cohortId={cohort.id} act={act} />
                        {s.quiz_results?.length > 0 && (
                          <ul style={{ marginTop: 12, display: "grid", gap: 4 }}>
                            {s.quiz_results.map((r, i) => <li key={i} className="co-muted">{r.quizTitle || "Quiz"} — {r.score} %{r.date ? ` · ${fmtDate(r.date)}` : ""}</li>)}
                          </ul>
                        )}
                      </td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="co-empty"><b>Aucun étudiant</b>{students.length ? "Aucun résultat pour ces filtres." : "Inscris le premier étudiant pour démarrer la cohorte."}</p>}
      </article>
    </>
  );
}

/* ---------- Séances ---------- */

const VIDEO_STATUS = { scheduled: "Programmée", live: "En cours", ended: "Terminée" };

function SessionItem({ session, canManage, onDelete, onCancel, act }) {
  const [recordings, setRecordings] = useState(null);
  const [recError, setRecError] = useState("");
  const hasMeeting = Boolean(session.video_platform);
  const cancelled = Boolean(session.cancelled_at);
  const ended = session.video_status === "ended" || cancelled;

  // La fenêtre est ouverte immédiatement (clic utilisateur) puis redirigée vers le lien personnel renvoyé par l'API.
  const open = (fetchLink, success) => {
    const win = window.open("", "_blank");
    return act(async () => {
      try {
        const { url } = await fetchLink(session.id);
        if (win) { win.opener = null; win.location.href = url; } else window.location.href = url;
      } catch (e) { if (win) win.close(); throw e; }
    }, success);
  };
  const loadRecordings = async () => {
    setRecError(""); setRecordings(null);
    try { setRecordings((await getRecordingsApi(session.id)).recordings); } catch (e) { setRecError(e.message); }
  };

  return (
    <div className="co-item">
      <div className="co-item-head">
        <h4>{session.title}</h4>
        <span className="co-badge">{SESSION_TYPES[session.type] || session.type}</span>
        {cancelled ? <span className="co-badge is-annulee">Annulée</span> : hasMeeting && <span className="co-badge">{VIDEO_STATUS[session.video_status] || session.video_status}</span>}
      </div>
      <div className="co-item-meta">
        <span><CalendarDays size={13} aria-hidden="true" /> {fmtLongDate(session.session_date)}</span>
        {session.start_time && <span>{session.start_time}{session.end_time ? ` – ${session.end_time}` : ""}</span>}
        {!hasMeeting && session.video_url && <a className="co-btn is-small" href={session.video_url} target="_blank" rel="noopener noreferrer"><Video size={13} aria-hidden="true" /> Rejoindre</a>}
        {hasMeeting && !ended && !canManage && <button className="co-btn is-small" type="button" onClick={() => open(getJoinLinkApi)}><Video size={13} aria-hidden="true" /> Rejoindre</button>}
        {hasMeeting && canManage && !cancelled && <button className="co-btn is-small" type="button" onClick={() => open(startMeetingApi, "Séance démarrée.")}><Video size={13} aria-hidden="true" /> {session.video_status === "live" ? "Rejoindre (modérateur)" : "Démarrer"}</button>}
        {hasMeeting && canManage && !ended && <button className="co-btn is-small" type="button" onClick={() => window.confirm("Terminer la séance pour tous les participants ?") && act(() => endMeetingApi(session.id), "Séance terminée.")}>Terminer</button>}
        {hasMeeting && canManage && <button className="co-btn is-small" type="button" onClick={() => act(() => syncMeetingApi(session.id), "Statut synchronisé.")}>Synchroniser</button>}
        {hasMeeting && <button className="co-btn is-small" type="button" onClick={loadRecordings}>Enregistrements</button>}
        {onCancel && !cancelled && session.session_date >= todayIso() && <button className="co-btn is-small" type="button" onClick={() => window.confirm("Annuler cette séance ? Les étudiants seront prévenus.") && onCancel()}>Annuler la séance</button>}
        {onDelete && <button className="co-btn is-small is-danger" type="button" onClick={onDelete}><Trash2 size={13} aria-hidden="true" /> Supprimer</button>}
      </div>
      {session.description && <p>{session.description}</p>}
      {recError && <p className="co-alert is-error" role="alert">{recError}</p>}
      {recordings && (
        <ul className="co-muted">
          {recordings.map((r) => (
            <li key={r.id}>{r.started_at ? new Date(r.started_at).toLocaleString("fr-FR") : "Enregistrement"} — {r.state}
              {r.playback.map((f) => <Fragment key={f.url}> · <a href={f.url} target="_blank" rel="noopener noreferrer">{f.type || "Voir"}</a></Fragment>)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Sessions({ detail, canManage, act }) {
  const { cohort, sessions } = detail;
  const [form, setForm] = useState(emptySession);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const [platforms, setPlatforms] = useState({ platforms: [], default: null });
  useEffect(() => {
    if (!canManage) return;
    listAvailableVideoPlatformsApi().then((r) => { setPlatforms(r); setForm((f) => (f.video_platform ? f : { ...f, video_platform: r.default || "" })); }).catch(() => {});
  }, [canManage]);
  const today = todayIso();
  const upcoming = sessions.filter((s) => s.session_date >= today);
  const past = sessions.filter((s) => s.session_date < today).reverse();

  const submit = async (e) => {
    e.preventDefault();
    if (await act(() => createSessionApi(cohort.id, form), "Séance programmée.")) setForm({ ...emptySession, video_platform: platforms.default || "" });
  };
  const group = (list) => list.map((s, i) => (
    <div key={s.id} style={{ display: "grid", gap: 8 }}>
      {(i === 0 || list[i - 1].session_date !== s.session_date) && <p className="co-day">{fmtLongDate(s.session_date)}</p>}
      <SessionItem session={s} canManage={canManage} act={act} onCancel={canManage ? () => act(() => cancelSessionApi(cohort.id, s.id), "Séance annulée.") : null} onDelete={canManage ? () => window.confirm("Supprimer cette séance ?") && act(() => deleteSessionApi(cohort.id, s.id), "Séance supprimée.") : null} />
    </div>
  ));

  return (
    <>
      {canManage && (
        <article className="co-card">
          <h3 style={{ marginBottom: 12 }}>Programmer une séance</h3>
          <form className="co-form" onSubmit={submit}>
            <label className="co-field"><span>Titre *</span><input value={form.title} onChange={set("title")} required maxLength={255} /></label>
            <label className="co-field"><span>Type</span>
              <select value={form.type} onChange={set("type")}>{Object.entries(SESSION_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="co-field"><span>Date *</span>
              <input type="date" value={form.session_date} onChange={set("session_date")} required min={cohort.start_date} max={cohort.type === "fixed" ? cohort.end_date : undefined} />
            </label>
            <div className="co-form" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <label className="co-field"><span>Début</span><input type="time" value={form.start_time} onChange={set("start_time")} /></label>
              <label className="co-field"><span>Fin</span><input type="time" value={form.end_time} onChange={set("end_time")} /></label>
            </div>
            <label className="co-field is-wide"><span>Plateforme de visioconférence</span>
              <select value={form.video_platform} onChange={set("video_platform")}>
                {platforms.platforms.map((p) => <option key={p.platform} value={p.platform}>{p.label} — réunion créée automatiquement</option>)}
                <option value="">Aucune</option>
                <option value="external">Lien externe (saisi à la main)</option>
              </select>
              {!platforms.platforms.length && <small className="co-muted">Aucune plateforme n’est configurée : « Configuration requise » dans Admin › Paramètres › Paramètres des plateformes vidéo.</small>}
            </label>
            {form.video_platform === "external" && <label className="co-field is-wide"><span>Lien de visioconférence</span><input type="url" value={form.video_url} onChange={set("video_url")} placeholder="https://…" /></label>}
            <label className="co-field is-wide"><span>Description</span><textarea value={form.description} onChange={set("description")} maxLength={3000} /></label>
            <div className="co-actions is-wide"><button className="co-btn is-primary" type="submit"><Plus size={15} aria-hidden="true" /> Programmer</button></div>
          </form>
        </article>
      )}
      <article className="co-card">
        <div className="co-head"><div><h3>Calendrier des séances</h3><p className="co-sub">{sessions.length} séance(s)</p></div></div>
        {sessions.length ? (
          <div className="co-list">
            {upcoming.length > 0 && <><h4>À venir</h4>{group(upcoming)}</>}
            {past.length > 0 && <><h4 style={{ marginTop: 8 }}>Passées</h4>{group(past)}</>}
          </div>
        ) : <p className="co-empty"><b>Aucune séance</b>{canManage ? "Programme la première séance ci-dessus." : "Le formateur n’a pas encore programmé de séance."}</p>}
      </article>
    </>
  );
}

/* ---------- Annonces ---------- */

function Announcements({ detail, canManage, act }) {
  const { cohort, announcements } = detail;
  const [form, setForm] = useState(emptyAnnouncement);
  const submit = async (e) => {
    e.preventDefault();
    if (await act(() => createAnnouncementApi(cohort.id, form), "Annonce publiée.")) setForm(emptyAnnouncement);
  };
  return (
    <>
      {canManage && (
        <article className="co-card">
          <h3 style={{ marginBottom: 12 }}>Publier une annonce</h3>
          <form className="co-form" onSubmit={submit}>
            <label className="co-field is-wide"><span>Titre *</span><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={255} /></label>
            <label className="co-field is-wide"><span>Message *</span><textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required maxLength={5000} /></label>
            <div className="co-actions is-wide"><button className="co-btn is-primary" type="submit"><Megaphone size={15} aria-hidden="true" /> Publier</button></div>
          </form>
        </article>
      )}
      <article className="co-card">
        <div className="co-head"><div><h3>Annonces</h3><p className="co-sub">{announcements.length} annonce(s)</p></div></div>
        {announcements.length ? (
          <div className="co-list">
            {announcements.map((a) => (
              <div className="co-item" key={a.id}>
                <div className="co-item-head"><h4>{a.title}</h4>
                  {canManage && <button className="co-btn is-small is-danger" type="button" onClick={() => window.confirm("Supprimer cette annonce ?") && act(() => deleteAnnouncementApi(cohort.id, a.id), "Annonce supprimée.")}><Trash2 size={13} aria-hidden="true" /> Supprimer</button>}
                </div>
                <p>{a.content}</p>
                <div className="co-item-meta"><span>{a.author_name || "Équipe"} · {fmtDateTime(a.created_at)}</span></div>
              </div>
            ))}
          </div>
        ) : <p className="co-empty"><b>Aucune annonce</b>{canManage ? "Publie un message pour les membres du groupe." : "Le formateur n’a rien publié pour le moment."}</p>}
      </article>
    </>
  );
}

/* ---------- Cours, ressources, devoirs, quiz ---------- */

function Resources({ detail, canManage, act }) {
  const { cohort, resources } = detail;
  const [form, setForm] = useState(emptyResource);
  const [filter, setFilter] = useState("tous");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const visible = resources.filter((r) => filter === "tous" || r.type === filter);
  const submit = async (e) => {
    e.preventDefault();
    if (await act(() => createResourceApi(cohort.id, form), "Élément publié.")) setForm(emptyResource);
  };
  return (
    <>
      {canManage && (
        <article className="co-card">
          <h3 style={{ marginBottom: 12 }}>Publier un cours, une ressource, un devoir ou un quiz</h3>
          <form className="co-form" onSubmit={submit}>
            <label className="co-field"><span>Type</span>
              <select value={form.type} onChange={set("type")}>{Object.entries(RESOURCE_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="co-field"><span>Titre *</span><input value={form.title} onChange={set("title")} required maxLength={255} /></label>
            <label className="co-field"><span>Lien (document, vidéo, quiz…)</span><input type="url" value={form.url} onChange={set("url")} placeholder="https://…" /></label>
            <label className="co-field"><span>Date limite (devoirs)</span><input type="date" value={form.due_date} onChange={set("due_date")} /></label>
            <label className="co-field is-wide"><span>Description</span><textarea value={form.description} onChange={set("description")} maxLength={3000} /></label>
            <div className="co-actions is-wide"><button className="co-btn is-primary" type="submit"><Plus size={15} aria-hidden="true" /> Publier</button></div>
          </form>
        </article>
      )}
      <article className="co-card">
        <div className="co-head">
          <div><h3>Contenus de la cohorte</h3><p className="co-sub">{resources.length} élément(s)</p></div>
          <select className="co-btn" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer par type">
            <option value="tous">Tous les types</option>
            {Object.entries(RESOURCE_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        {visible.length ? (
          <div className="co-list">
            {visible.map((r) => (
              <div className="co-item" key={r.id}>
                <div className="co-item-head"><h4><FileText size={14} aria-hidden="true" style={{ verticalAlign: "-2px" }} /> {r.title}</h4><span className="co-badge">{RESOURCE_TYPES[r.type] || r.type}</span></div>
                {r.description && <p>{r.description}</p>}
                <div className="co-item-meta">
                  {r.due_date && <span><CalendarDays size={13} aria-hidden="true" /> À rendre avant le {fmtDate(r.due_date)}</span>}
                  {r.url && <a className="co-btn is-small" href={r.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} aria-hidden="true" /> Ouvrir</a>}
                  {canManage && <button className="co-btn is-small is-danger" type="button" onClick={() => window.confirm("Supprimer cet élément ?") && act(() => deleteResourceApi(cohort.id, r.id), "Élément supprimé.")}><Trash2 size={13} aria-hidden="true" /> Supprimer</button>}
                </div>
              </div>
            ))}
          </div>
        ) : <p className="co-empty"><b>Rien pour le moment</b>{canManage ? "Publie un cours, une ressource ou un devoir." : "Les contenus du formateur apparaîtront ici."}</p>}
      </article>
    </>
  );
}
