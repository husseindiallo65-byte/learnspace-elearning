import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArchiveRestore, Check, ChevronLeft, ChevronRight, Search, Trash2, UserPlus, X } from "lucide-react";
import { CartesianGrid, Line, LineChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  addCohortStudentApi,
  getCohortCalendarApi,
  getCohortStatsApi,
  listMembershipsApi,
  removeCohortStudentApi,
  setEnrollmentStatusApi,
  updateCohortApi,
  deleteCohortApi,
} from "../../utils/apiCohorts.js";
import { Bar, CohortCard, EnrollBadge, Person, fmtDate } from "../../components/cohorts/cohortUi.jsx";
import { notifyCohortsChanged } from "./cohortPages.js";

const dateTime = (value) => (value ? new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

function useMemberships() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setRows((await listMembershipsApi()).memberships); setError(""); }
    catch (e) { setError(e.message); setRows([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { rows, error, setError, load };
}

function Feedback({ notice, error }) {
  return (
    <>
      {notice && <p className="co-alert is-success" role="status">{notice}</p>}
      {error && <p className="co-alert is-error" role="alert">{error}</p>}
    </>
  );
}

// ---------- C. Demandes d'inscription ----------

const REQUEST_TABS = [
  ["en_attente", "En attente"], ["confirmee", "Acceptées"], ["refusee", "Refusées"], ["", "Toutes"],
];

export function CohortRequests() {
  const { rows, error, setError, load } = useMemberships();
  const [tab, setTab] = useState("en_attente");
  const [q, setQ] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(null);

  const requests = useMemo(() => (rows || []).filter((m) => m.status !== "annulee"), [rows]);
  const count = (status) => requests.filter((m) => !status || m.status === status).length;
  const cohorts = useMemo(() => [...new Map((rows || []).map((m) => [m.cohort_id, m.cohort_name])).entries()], [rows]);
  const visible = requests.filter((m) =>
    (!tab || m.status === tab)
    && (!cohortId || String(m.cohort_id) === cohortId)
    && (!q.trim() || `${m.student_name} ${m.student_email} ${m.cohort_name}`.toLowerCase().includes(q.trim().toLowerCase())));

  async function decide(m, status) {
    setNotice(""); setError(""); setBusy(m.id);
    try {
      await setEnrollmentStatusApi(m.cohort_id, m.student_id, status);
      setNotice(status === "confirmee" ? `${m.student_name} a été accepté(e) dans « ${m.cohort_name} ».` : `La demande de ${m.student_name} a été refusée.`);
      await load(); notifyCohortsChanged();
    } catch (e) { setError(e.message); } finally { setBusy(null); }
  }

  return (
    <div className="co-root">
      <Feedback notice={notice} error={error} />
      <div className="co-tabs" role="tablist" aria-label="Filtrer les demandes">
        {REQUEST_TABS.map(([value, label]) => (
          <button key={label} type="button" role="tab" aria-selected={tab === value} className={`co-tab ${tab === value ? "is-active" : ""}`} onClick={() => setTab(value)}>
            {label} <span className="co-count">{count(value)}</span>
          </button>
        ))}
      </div>
      <article className="co-card">
        <div className="co-filters">
          <label className="co-field co-search"><span>Recherche</span><Search size={15} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Étudiant, e-mail, cohorte…" /></label>
          <label className="co-field"><span>Cohorte</span>
            <select value={cohortId} onChange={(e) => setCohortId(e.target.value)}><option value="">Toutes</option>{cohorts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
          </label>
        </div>
      </article>
      <article className="co-card">
        {rows === null ? <p className="co-empty" role="status">Chargement des demandes…</p> : visible.length ? (
          <div className="co-table-wrap">
            <table className="co-table">
              <thead><tr><th>Étudiant</th><th>Cohorte demandée</th><th>Date de la demande</th><th>Statut</th><th>Actions</th></tr></thead>
              <tbody>
                {visible.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Étudiant"><Person name={m.student_name} email={m.student_email} avatar={m.student_avatar} /></td>
                    <td data-label="Cohorte"><Link to={`/admin/cohorts/${m.cohort_id}`}>{m.cohort_name}</Link></td>
                    <td data-label="Demandée le">{dateTime(m.enrolled_at)}</td>
                    <td data-label="Statut"><EnrollBadge status={m.status} /></td>
                    <td data-label="Actions">
                      {m.status === "en_attente" ? (
                        <div className="co-actions" style={{ justifyContent: "flex-start" }}>
                          <button type="button" className="co-btn is-primary is-small" disabled={busy === m.id} onClick={() => decide(m, "confirmee")}><Check size={13} aria-hidden="true" /> Accepter</button>
                          <button type="button" className="co-btn is-small is-danger" disabled={busy === m.id} onClick={() => decide(m, "refusee")}><X size={13} aria-hidden="true" /> Refuser</button>
                        </div>
                      ) : <span className="co-muted">{m.decided_at ? `Traitée le ${fmtDate(m.decided_at)}` : "—"}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="co-empty"><b>{tab === "en_attente" ? "Aucune demande en attente" : "Aucune demande"}</b>Les demandes des étudiants apparaîtront ici.</p>}
      </article>
    </div>
  );
}

// ---------- D. Étudiants inscrits ----------

export function CohortStudents({ cohorts, users }) {
  const { rows, error, setError, load } = useMemberships();
  const [cohortId, setCohortId] = useState("");
  const [q, setQ] = useState("");
  const [notice, setNotice] = useState("");
  const [profile, setProfile] = useState(null);
  const [adding, setAdding] = useState({ cohort: "", student: "" });

  const confirmed = useMemo(() => (rows || []).filter((m) => m.status === "confirmee"), [rows]);
  const visible = confirmed.filter((m) =>
    (!cohortId || String(m.cohort_id) === cohortId)
    && (!q.trim() || `${m.student_name} ${m.student_email}`.toLowerCase().includes(q.trim().toLowerCase())));
  const students = useMemo(() => users.filter((u) => u.role === "STUDENT"), [users]);
  const openCohorts = (cohorts || []).filter((c) => !["archivee", "terminee"].includes(c.status));

  async function remove(m) {
    if (!window.confirm(`Retirer ${m.student_name} de « ${m.cohort_name} » ? L’historique est conservé.`)) return;
    setNotice(""); setError("");
    try { await removeCohortStudentApi(m.cohort_id, m.student_id); setNotice(`${m.student_name} a été retiré(e) de la cohorte.`); await load(); notifyCohortsChanged(); }
    catch (e) { setError(e.message); }
  }
  async function add(event) {
    event.preventDefault();
    setNotice(""); setError("");
    try {
      await addCohortStudentApi(Number(adding.cohort), Number(adding.student));
      setNotice("Étudiant ajouté à la cohorte."); setAdding({ cohort: "", student: "" }); await load(); notifyCohortsChanged();
    } catch (e) { setError(e.message); }
  }

  const history = profile ? (rows || []).filter((m) => m.student_id === profile.student_id) : [];
  const account = profile ? users.find((u) => u.id === profile.student_id) : null;

  return (
    <div className="co-root">
      <Feedback notice={notice} error={error} />
      <article className="co-card">
        <div className="co-head"><div><h3>Ajouter un étudiant à une cohorte</h3><p className="co-sub">Inscription directe par l’administration, dans la limite des places disponibles.</p></div></div>
        <form className="co-filters" onSubmit={add}>
          <label className="co-field"><span>Cohorte</span>
            <select value={adding.cohort} onChange={(e) => setAdding({ ...adding, cohort: e.target.value })} required><option value="">Choisir…</option>{openCohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
          <label className="co-field"><span>Étudiant</span>
            <select value={adding.student} onChange={(e) => setAdding({ ...adding, student: e.target.value })} required><option value="">Choisir…</option>{students.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.email}</option>)}</select>
          </label>
          <div className="co-field"><span aria-hidden="true">&nbsp;</span><button className="co-btn is-primary" type="submit" disabled={!adding.cohort || !adding.student}><UserPlus size={15} aria-hidden="true" /> Ajouter</button></div>
        </form>
      </article>
      <article className="co-card">
        <div className="co-filters">
          <label className="co-field co-search"><span>Recherche</span><Search size={15} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou e-mail…" /></label>
          <label className="co-field"><span>Cohorte</span>
            <select value={cohortId} onChange={(e) => setCohortId(e.target.value)}><option value="">Toutes</option>{(cohorts || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
        </div>
      </article>
      <article className="co-card">
        <div className="co-head"><div><h3>{visible.length} étudiant{visible.length > 1 ? "s" : ""} inscrit{visible.length > 1 ? "s" : ""}</h3></div></div>
        {rows === null ? <p className="co-empty" role="status">Chargement…</p> : visible.length ? (
          <div className="co-table-wrap">
            <table className="co-table">
              <thead><tr><th>Étudiant</th><th>Cohorte</th><th>Inscrit le</th><th>Progression</th><th>Actions</th></tr></thead>
              <tbody>
                {visible.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Étudiant"><Person name={m.student_name} email={m.student_email} avatar={m.student_avatar} /></td>
                    <td data-label="Cohorte"><Link to={`/admin/cohorts/${m.cohort_id}`}>{m.cohort_name}</Link></td>
                    <td data-label="Inscrit le">{fmtDate(m.enrolled_at)}</td>
                    <td data-label="Progression" style={{ minWidth: 130 }}>{m.progress === null || m.progress === undefined ? <span className="co-muted">Non renseignée</span> : <><Bar value={m.progress} /><small>{m.progress} %</small></>}</td>
                    <td data-label="Actions">
                      <div className="co-actions" style={{ justifyContent: "flex-start" }}>
                        <button type="button" className="co-btn is-small" onClick={() => setProfile(m)}>Profil</button>
                        <button type="button" className="co-btn is-small is-danger" onClick={() => remove(m)} aria-label={`Retirer ${m.student_name}`}><Trash2 size={13} aria-hidden="true" /> Retirer</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="co-empty"><b>Aucun étudiant inscrit</b>Les étudiants confirmés dans une cohorte apparaîtront ici.</p>}
      </article>

      {profile && (
        <article className="co-card" aria-label={`Profil de ${profile.student_name}`}>
          <div className="co-head">
            <Person name={profile.student_name} email={profile.student_email} avatar={profile.student_avatar} />
            <button type="button" className="co-btn is-small" onClick={() => setProfile(null)}>Fermer</button>
          </div>
          {account?.created_at && <p className="co-sub">Compte créé le {fmtDate(account.created_at)}</p>}
          <div className="co-table-wrap">
            <table className="co-table">
              <thead><tr><th>Cohorte</th><th>Statut</th><th>Demande</th><th>Progression</th></tr></thead>
              <tbody>
                {history.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Cohorte"><Link to={`/admin/cohorts/${m.cohort_id}`}>{m.cohort_name}</Link></td>
                    <td data-label="Statut"><EnrollBadge status={m.status} /></td>
                    <td data-label="Demande">{fmtDate(m.enrolled_at)}</td>
                    <td data-label="Progression">{m.progress === null || m.progress === undefined ? "—" : `${m.progress} %`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </div>
  );
}

// ---------- E. Calendrier ----------

const SESSION_TYPES = { live: "Live", formation: "Formation", tp: "TP", examen: "Examen", devoir: "Devoir" };
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeRange = (s) => (s.start_time ? `${s.start_time}${s.end_time ? `–${s.end_time}` : ""}` : "Journée");

export function CohortCalendar({ cohorts, users }) {
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });

  useEffect(() => {
    let alive = true;
    getCohortCalendarApi().then((d) => alive && setSessions(d.sessions)).catch((e) => { if (alive) { setError(e.message); setSessions([]); } });
    return () => { alive = false; };
  }, []);

  const teachers = users.filter((u) => u.role === "TEACHER");
  const filtered = (sessions || []).filter((s) => (!cohortId || String(s.cohort_id) === cohortId) && (!teacherId || String(s.teacher_id) === teacherId));
  const byDay = useMemo(() => {
    const map = new Map();
    for (const s of filtered) { if (!map.has(s.session_date)) map.set(s.session_date, []); map.get(s.session_date).push(s); }
    return map;
  }, [filtered]);
  const today = ymd(new Date());
  const upcoming = filtered.filter((s) => s.session_date >= today).slice(0, 8);

  const first = (month.getDay() + 6) % 7; // semaine commençant le lundi
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((first + daysInMonth) / 7) * 7 }, (_, i) => {
    const day = i - first + 1;
    return day >= 1 && day <= daysInMonth ? ymd(new Date(month.getFullYear(), month.getMonth(), day)) : null;
  });
  const shift = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="co-root">
      <Feedback error={error} />
      <article className="co-card">
        <div className="co-filters">
          <label className="co-field"><span>Cohorte</span>
            <select value={cohortId} onChange={(e) => setCohortId(e.target.value)}><option value="">Toutes</option>{(cohorts || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
          <label className="co-field"><span>Formateur</span>
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)}><option value="">Tous</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          </label>
        </div>
      </article>

      <div className="co-two">
        <article className="co-card">
          <div className="co-head">
            <h3 style={{ textTransform: "capitalize" }}>{month.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</h3>
            <div className="co-actions">
              <button type="button" className="co-btn is-small" onClick={() => shift(-1)} aria-label="Mois précédent"><ChevronLeft size={15} /></button>
              <button type="button" className="co-btn is-small" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Aujourd’hui</button>
              <button type="button" className="co-btn is-small" onClick={() => shift(1)} aria-label="Mois suivant"><ChevronRight size={15} /></button>
            </div>
          </div>
          {sessions === null ? <p className="co-empty" role="status">Chargement du calendrier…</p> : (
            <div className="co-cal" role="grid" aria-label="Calendrier des séances">
              {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => <span className="co-cal-h" key={d}>{d}</span>)}
              {cells.map((date, i) => {
                const items = date ? byDay.get(date) || [] : [];
                return (
                  <div key={i} className={`co-cal-day ${date ? "" : "is-off"} ${date === today ? "is-today" : ""} ${items.length ? "has-items" : ""}`}>
                    {date && <b>{Number(date.slice(8))}</b>}
                    {items.slice(0, 3).map((s) => (
                      <Link key={s.id} className={`co-cal-ev is-${s.type}`} to={`/admin/cohorts/${s.cohort_id}`} title={`${s.title} — ${s.cohort_name} (${timeRange(s)})`}>{s.start_time ? `${s.start_time} ` : ""}{s.title}</Link>
                    ))}
                    {items.length > 3 && <small className="co-muted">+{items.length - 3}</small>}
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="co-card co-side">
          <div className="co-head"><h3>Prochaines séances</h3></div>
          {upcoming.length ? (
            <ul className="co-list">
              {upcoming.map((s) => (
                <li key={s.id}>
                  <div>
                    <strong>{s.title}</strong>
                    <small>{fmtDate(s.session_date)} · {timeRange(s)} · {SESSION_TYPES[s.type] || s.type}</small>
                    <small><Link to={`/admin/cohorts/${s.cohort_id}`}>{s.cohort_name}</Link>{s.teacher_name ? ` · ${s.teacher_name}` : ""}</small>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="co-empty"><b>Aucune séance à venir</b>Les séances planifiées dans les cohortes apparaîtront ici.</p>}
        </article>
      </div>
    </div>
  );
}

// ---------- F. Cohortes archivées ----------

export function CohortArchive({ cohorts, onChanged }) {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const archived = (cohorts || []).filter((c) => ["archivee", "cloturee"].includes(c.display_status) || c.status === "archivee")
    .filter((c) => !q.trim() || `${c.name} ${c.course_title || ""} ${c.teacher_name || ""}`.toLowerCase().includes(q.trim().toLowerCase()));

  async function restore(c) {
    setNotice(""); setError("");
    try {
      const { cohort } = await updateCohortApi(c.id, { status: "ouverte" });
      setNotice(cohort.display_status === "cloturee"
        ? `« ${c.name} » est sortie des archives, mais sa date de fin est dépassée : modifie les dates pour la rouvrir.`
        : `« ${c.name} » a été restaurée. Ses inscriptions restent fermées jusqu’à leur réouverture.`);
      await onChanged();
    } catch (e) { setError(e.message); }
  }
  async function remove(c) {
    if (!window.confirm(`Supprimer définitivement « ${c.name} » ? Son historique (inscriptions, séances, annonces) sera perdu.`)) return;
    setNotice(""); setError("");
    try { await deleteCohortApi(c.id); setNotice("Cohorte supprimée."); await onChanged(); } catch (e) { setError(e.message); }
  }

  return (
    <div className="co-root">
      <Feedback notice={notice} error={error} />
      <article className="co-card">
        <div className="co-filters">
          <label className="co-field co-search"><span>Recherche</span><Search size={15} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, formation, formateur…" /></label>
        </div>
      </article>
      {cohorts === null ? <p className="co-empty" role="status">Chargement…</p> : archived.length ? (
        <div className="co-grid">
          {archived.map((c) => (
            <CohortCard key={c.id} cohort={c} actions={
              <>
                <Link className="co-btn is-primary is-small" to={`/admin/cohorts/${c.id}`}>Historique</Link>
                {c.status === "archivee" && <button type="button" className="co-btn is-small" onClick={() => restore(c)}><ArchiveRestore size={13} aria-hidden="true" /> Restaurer</button>}
                <button type="button" className="co-btn is-small is-danger" onClick={() => remove(c)} aria-label={`Supprimer ${c.name}`}><Trash2 size={13} aria-hidden="true" /></button>
              </>
            } />
          ))}
        </div>
      ) : <p className="co-empty"><b>Aucune cohorte archivée ou clôturée</b>Les cohortes terminées ou archivées seront conservées ici avec leur historique.</p>}
    </div>
  );
}

// ---------- G. Statistiques ----------

const monthLabel = (ym) => new Date(`${ym}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });

export function CohortStatsPage({ renderStats }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    getCohortStatsApi().then((d) => alive && setStats(d)).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, []);
  const evolution = (stats?.evolution || []).map((r) => ({ ...r, label: monthLabel(r.month) }));

  return (
    <div className="co-root">
      <Feedback error={error} />
      {!stats && !error && <p className="co-empty" role="status">Chargement des statistiques…</p>}
      {stats && (
        <>
          {renderStats(stats)}
          <article className="co-card">
            <div className="co-head"><div><h3>Évolution des inscriptions</h3><p className="co-sub">Demandes reçues et inscriptions confirmées, par mois (12 derniers mois)</p></div></div>
            <div className="co-chart">
              {evolution.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={evolution} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120,120,120,.25)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="requests" name="Demandes" stroke="#2a6f9a" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="confirmed" name="Confirmées" stroke="#00f08b" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="co-chart-empty">Aucune inscription enregistrée pour le moment.</p>}
            </div>
          </article>
        </>
      )}
    </div>
  );
}
