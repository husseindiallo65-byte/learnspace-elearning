import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Construction, Download, Search, Trash2 } from "lucide-react";
import { useAuth } from "../../auth/AuthContext.jsx";
import { listPaymentsApi, listQuizResultsApi, listSecurityLogsApi } from "../../utils/apiAdmin.js";
import {
  createAnnouncementApi,
  createResourceApi,
  createSessionApi,
  deleteResourceApi,
  getCohortCalendarApi,
  getCohortStatsApi,
  listAllAnnouncementsApi,
  listAllResourcesApi,
  listCohortsApi,
  listMembershipsApi,
  updateCohortApi,
} from "../../utils/apiCohorts.js";
import { ENROLL_LABELS } from "../../components/cohorts/cohortUi.jsx";
import { formatDate } from "./AdminOverview.jsx";

// ---------- Outils communs ----------

const PASS = 70; // seuil de réussite des quiz utilisé par l'API des statistiques

export function downloadCsv(filename, header, rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [header, ...rows].map((row) => row.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function useLoad(loader, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try { setData(await loader()); setError(""); } catch (e) { setError(e.message); setData((d) => d ?? {}); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload, setError };
}

const Card = ({ title, subtitle, actions, children }) => (
  <article className="adm-card">
    {(title || actions) && (
      <header className="adm-card-head">
        <div>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</div>
        {actions}
      </header>
    )}
    {children}
  </article>
);
const Alert = ({ error }) => (error ? <p className="adm-alert" role="alert">{error}</p> : null);
const Notice = ({ text }) => (text ? <p className="adm-notice" role="status">{text}</p> : null);
const Empty = ({ children }) => <p className="adm-empty">{children}</p>;
const Loading = () => <p className="adm-empty" role="status">Chargement…</p>;
const SearchBox = ({ value, onChange, placeholder }) => (
  <label className="adm-inline-search"><Search size={15} aria-hidden="true" /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>
);
const Stats = ({ items }) => (
  <div className="adm-stats">
    {items.map(([label, value, hint]) => (
      <div className="adm-stat" key={label}><span className="adm-stat-label">{label}</span><span className="adm-stat-value">{value}</span>{hint && <span className="adm-stat-hint">{hint}</span>}</div>
    ))}
  </div>
);
const Table = ({ head, children }) => (
  <div className="adm-table-wrap"><table className="adm-table"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);
const Pct = ({ value }) => (value === null || value === undefined ? <span className="adm-muted">—</span> : (
  <span className="adm-pct"><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /><b>{Math.round(value)} %</b></span>
));
const avg = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);
const students = (users) => users.filter((u) => u.role === "STUDENT");
const teachers = (users) => users.filter((u) => u.role === "TEACHER");

/** Rubrique prévue mais pas encore branchée : on l'affirme clairement, sans données fictives. */
export function NotImplemented({ title, missing, available }) {
  return (
    <article className="adm-card adm-todo">
      <span className="adm-todo-icon"><Construction size={22} aria-hidden="true" /></span>
      <div>
        <h2>{title}</h2>
        <p><b>Fonctionnalité à implémenter.</b> {missing}</p>
        {available && <p className="adm-muted">{available}</p>}
      </div>
    </article>
  );
}

// ---------- D. Étudiants ----------

export function StudentsNew({ users }) {
  const [days, setDays] = useState(30);
  const since = Date.now() - days * 86400000;
  const list = students(users).filter((s) => new Date(s.created_at).getTime() >= since);
  return (
    <Card title="Nouveaux étudiants" subtitle={`${list.length} compte(s) créé(s) sur la période`}
      actions={<div className="adm-segmented" role="group" aria-label="Période">{[7, 30, 90].map((d) => <button type="button" key={d} className={days === d ? "is-active" : ""} onClick={() => setDays(d)}>{d} jours</button>)}</div>}>
      {list.length ? (
        <Table head={["Nom", "Email", "Inscrit le"]}>
          {list.map((s) => <tr key={s.id}><td data-label="Nom"><strong>{s.name}</strong></td><td data-label="Email">{s.email}</td><td data-label="Inscrit le">{formatDate(s.created_at)}</td></tr>)}
        </Table>
      ) : <Empty>Aucun nouvel étudiant sur cette période.</Empty>}
    </Card>
  );
}

export function StudentProfiles({ users, enrollments }) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState(null);
  const all = students(users);
  const visible = all.filter((s) => `${s.name} ${s.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const { data: ms } = useLoad(listMembershipsApi);
  const { data: qr } = useLoad(listQuizResultsApi);
  const student = all.find((s) => s.id === selected);
  const myEnr = enrollments.filter((e) => e.user_id === selected);
  const myCohorts = (ms?.memberships || []).filter((m) => m.student_id === selected);
  const myQuiz = (qr?.results || []).filter((r) => r.user_id === selected);

  return (
    <div className="adm-split">
      <Card title="Étudiants" actions={<SearchBox value={q} onChange={setQ} placeholder="Rechercher…" />}>
        {visible.length ? (
          <ul className="adm-pick">
            {visible.map((s) => (
              <li key={s.id}><button type="button" className={selected === s.id ? "is-active" : ""} onClick={() => setSelected(s.id)}><strong>{s.name}</strong><small>{s.email}</small></button></li>
            ))}
          </ul>
        ) : <Empty>Aucun étudiant trouvé.</Empty>}
      </Card>
      <div className="adm-stack">
        {!student ? <Card><Empty>Choisis un étudiant pour consulter son profil.</Empty></Card> : (
          <>
            <Card title={student.name} subtitle={`${student.email} · compte créé le ${formatDate(student.created_at)}`}>
              <Stats items={[["Formations suivies", myEnr.length], ["Progression moyenne", myEnr.length ? `${avg(myEnr.map((e) => Number(e.progress || 0)))} %` : "—"], ["Cohortes confirmées", myCohorts.filter((m) => m.status === "confirmee").length], ["Quiz passés", myQuiz.length]]} />
            </Card>
            <Card title="Formations">
              {myEnr.length ? <Table head={["Formation", "Progression", "Inscrit le"]}>{myEnr.map((e) => <tr key={e.id}><td data-label="Formation">{e.course_title}</td><td data-label="Progression"><Pct value={Number(e.progress || 0)} /></td><td data-label="Inscrit le">{formatDate(e.enrolled_at)}</td></tr>)}</Table> : <Empty>Aucune inscription individuelle.</Empty>}
            </Card>
            <Card title="Cohortes">
              {myCohorts.length ? <Table head={["Cohorte", "Statut", "Demande", "Progression"]}>{myCohorts.map((m) => <tr key={m.id}><td data-label="Cohorte"><Link to={`/admin/cohorts/${m.cohort_id}`}>{m.cohort_name}</Link></td><td data-label="Statut">{ENROLL_LABELS[m.status] || m.status}</td><td data-label="Demande">{formatDate(m.enrolled_at)}</td><td data-label="Progression"><Pct value={m.progress ?? null} /></td></tr>)}</Table> : <Empty>Aucune cohorte.</Empty>}
            </Card>
            <Card title="Résultats aux quiz">
              {myQuiz.length ? <Table head={["Quiz", "Formation", "Score", "Date"]}>{myQuiz.map((r, i) => <tr key={i}><td data-label="Quiz">{r.quiz_title || "—"}</td><td data-label="Formation">{r.course_title || "—"}</td><td data-label="Score"><Pct value={r.score} /></td><td data-label="Date">{formatDate(r.date)}</td></tr>)}</Table> : <Empty>Aucun quiz passé.</Empty>}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

export function StudentProgress({ users, enrollments }) {
  const [q, setQ] = useState("");
  const { data: ms, error } = useLoad(listMembershipsApi);
  const rows = students(users).map((s) => {
    const mine = enrollments.filter((e) => e.user_id === s.id);
    return { s, count: mine.length, done: mine.filter((e) => e.completed).length, progress: avg(mine.map((e) => Number(e.progress || 0))) };
  }).filter((r) => `${r.s.name} ${r.s.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const cohortRows = (ms?.memberships || []).filter((m) => m.status === "confirmee" && m.progress !== null && m.progress !== undefined);
  return (
    <>
      <Alert error={error} />
      <Card title="Progression dans les formations" subtitle="Progression enregistrée automatiquement lorsque l’étudiant suit ses cours" actions={<SearchBox value={q} onChange={setQ} placeholder="Rechercher un étudiant…" />}>
        {rows.length ? (
          <Table head={["Étudiant", "Formations", "Terminées", "Progression moyenne"]}>
            {rows.map(({ s, count, done, progress }) => <tr key={s.id}><td data-label="Étudiant"><strong>{s.name}</strong><br /><small className="adm-muted">{s.email}</small></td><td data-label="Formations">{count}</td><td data-label="Terminées">{done}</td><td data-label="Progression"><Pct value={progress} /></td></tr>)}
          </Table>
        ) : <Empty>Aucun étudiant trouvé.</Empty>}
      </Card>
      <Card title="Progression dans les cohortes" subtitle="Saisie par les formateurs">
        {cohortRows.length ? (
          <Table head={["Étudiant", "Cohorte", "Progression"]}>
            {cohortRows.map((m) => <tr key={m.id}><td data-label="Étudiant">{m.student_name}</td><td data-label="Cohorte"><Link to={`/admin/cohorts/${m.cohort_id}`}>{m.cohort_name}</Link></td><td data-label="Progression"><Pct value={m.progress} /></td></tr>)}
          </Table>
        ) : <Empty>Aucune progression de cohorte saisie pour le moment.</Empty>}
      </Card>
    </>
  );
}

/** Résultats de quiz : `variant="students"` = synthèse par étudiant, `"evaluations"` = toutes les tentatives. */
export function QuizResults({ variant }) {
  const { data, error } = useLoad(listQuizResultsApi);
  const [q, setQ] = useState("");
  const [course, setCourse] = useState("");
  const results = data?.results || [];
  const courses = [...new Set(results.map((r) => r.course_title).filter(Boolean))];
  const list = results.filter((r) => (!course || r.course_title === course) && `${r.user_name} ${r.user_email} ${r.quiz_title || ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const scored = list.filter((r) => r.score !== null);
  const byStudent = [...list.reduce((m, r) => { (m.get(r.user_id) || m.set(r.user_id, []).get(r.user_id)).push(r); return m; }, new Map()).values()];
  const filters = (
    <div className="adm-filters">
      <SearchBox value={q} onChange={setQ} placeholder="Étudiant ou quiz…" />
      <select value={course} onChange={(e) => setCourse(e.target.value)} aria-label="Formation"><option value="">Toutes les formations</option>{courses.map((c) => <option key={c}>{c}</option>)}</select>
    </div>
  );
  return (
    <>
      <Alert error={error} />
      <Stats items={[["Tentatives", list.length], ["Score moyen", avg(scored.map((r) => r.score)) === null ? "—" : `${avg(scored.map((r) => r.score))} %`], [`Réussite (≥ ${PASS} %)`, scored.length ? `${Math.round((scored.filter((r) => r.score >= PASS).length / scored.length) * 100)} %` : "—"], ["Étudiants concernés", byStudent.length]]} />
      <Card title={variant === "students" ? "Performances par étudiant" : "Résultats des évaluations"} actions={filters}>
        {!data ? <Loading /> : !list.length ? <Empty>Aucun résultat de quiz enregistré.</Empty> : variant === "students" ? (
          <Table head={["Étudiant", "Tentatives", "Score moyen", "Meilleur score", "Dernière tentative"]}>
            {byStudent.map((rs) => { const sc = rs.map((r) => r.score).filter((v) => v !== null); return (
              <tr key={rs[0].user_id}><td data-label="Étudiant"><strong>{rs[0].user_name}</strong><br /><small className="adm-muted">{rs[0].user_email}</small></td><td data-label="Tentatives">{rs.length}</td><td data-label="Score moyen"><Pct value={avg(sc)} /></td><td data-label="Meilleur">{sc.length ? `${Math.max(...sc)} %` : "—"}</td><td data-label="Dernière">{formatDate(rs[0].date)}</td></tr>); })}
          </Table>
        ) : (
          <Table head={["Étudiant", "Quiz", "Formation", "Score", "Date"]}>
            {list.map((r, i) => <tr key={i}><td data-label="Étudiant">{r.user_name}</td><td data-label="Quiz">{r.quiz_title || "—"}</td><td data-label="Formation">{r.course_title || "—"}</td><td data-label="Score"><Pct value={r.score} /></td><td data-label="Date">{formatDate(r.date)}</td></tr>)}
          </Table>
        )}
      </Card>
    </>
  );
}

// ---------- E. Formateurs ----------

export function TeacherCourseAssign({ users, courses, onSaveCourses }) {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const names = teachers(users).map((t) => t.name);
  function assign(course, instructor) {
    setNotice(""); setError("");
    try {
      onSaveCourses(courses.map((c) => (c.id === course.id ? { ...c, instructor } : c)));
      setNotice(`« ${course.title} » est maintenant assignée à ${instructor}.`);
    } catch { setError("Impossible d’enregistrer l’affectation dans le stockage local."); }
  }
  return (
    <Card title="Affectation aux formations" subtitle="Le formateur affiché sur chaque formation du catalogue">
      <Notice text={notice} /><Alert error={error} />
      {courses.length ? (
        <Table head={["Formation", "Catégorie", "Formateur"]}>
          {courses.map((c) => (
            <tr key={c.id}>
              <td data-label="Formation"><strong>{c.title}</strong></td><td data-label="Catégorie">{c.category}</td>
              <td data-label="Formateur">
                <select value={c.instructor || ""} onChange={(e) => assign(c, e.target.value)} aria-label={`Formateur de ${c.title}`}>
                  {c.instructor && !names.includes(c.instructor) && <option value={c.instructor}>{c.instructor} (hors comptes)</option>}
                  {!c.instructor && <option value="">Non affecté</option>}
                  {names.map((n) => <option key={n}>{n}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </Table>
      ) : <Empty>Aucune formation dans le catalogue.</Empty>}
      <p className="adm-muted adm-foot">Le catalogue des formations est enregistré dans ce navigateur : l’affectation n’est pas partagée avec les autres appareils.</p>
    </Card>
  );
}

export function TeacherCohortAssign({ users }) {
  const { data, error, reload, setError } = useLoad(listCohortsApi);
  const [notice, setNotice] = useState("");
  const list = (data?.cohorts || []).filter((c) => c.status !== "archivee");
  async function assign(c, id) {
    setNotice(""); setError("");
    try { await updateCohortApi(c.id, { teacher_id: id ? Number(id) : null }); setNotice(`Formateur de « ${c.name} » mis à jour.`); reload(); }
    catch (e) { setError(e.message); }
  }
  return (
    <Card title="Affectation aux cohortes" subtitle="Formateur responsable de chaque cohorte">
      <Notice text={notice} /><Alert error={error} />
      {!data ? <Loading /> : list.length ? (
        <Table head={["Cohorte", "Formation", "Co-formateurs", "Formateur responsable"]}>
          {list.map((c) => (
            <tr key={c.id}>
              <td data-label="Cohorte"><Link to={`/admin/cohorts/${c.id}`}>{c.name}</Link></td>
              <td data-label="Formation">{c.course_title || "—"}</td>
              <td data-label="Co-formateurs">{(c.co_teachers || []).map((t) => t.name).join(", ") || "—"}</td>
              <td data-label="Responsable">
                <select value={c.teacher_id ?? ""} onChange={(e) => assign(c, e.target.value)} aria-label={`Formateur de ${c.name}`}>
                  <option value="">Non affecté</option>{teachers(users).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </Table>
      ) : <Empty>Aucune cohorte à affecter.</Empty>}
    </Card>
  );
}

export function TeacherFollowUp({ users, courses, title = "Suivi des formateurs" }) {
  const { data, error } = useLoad(async () => ({ cohorts: (await listCohortsApi()).cohorts, stats: await getCohortStatsApi() }));
  const rows = teachers(users).map((t) => {
    const led = (data?.cohorts || []).filter((c) => c.teacher_id === t.id || (c.co_teachers || []).some((x) => x.id === t.id));
    const st = led.map((c) => data.stats.cohorts.find((x) => x.id === c.id)).filter(Boolean);
    return {
      t, formations: courses.filter((c) => c.instructor === t.name).length, cohorts: led.length,
      students: led.reduce((n, c) => n + c.student_count, 0),
      progress: avg(st.filter((x) => x.avg_progress !== null).map((x) => x.avg_progress)),
      activity: st.reduce((n, x) => n + x.activity, 0),
    };
  });
  const exportCsv = () => downloadCsv("formateurs.csv", ["Formateur", "Email", "Formations", "Cohortes", "Étudiants en cohorte", "Progression moyenne (%)", "Contenus publiés"],
    rows.map((r) => [r.t.name, r.t.email, r.formations, r.cohorts, r.students, r.progress ?? "", r.activity]));
  return (
    <Card title={title} subtitle="Formations, cohortes, étudiants et contenus publiés par formateur"
      actions={<button type="button" className="adm-btn" onClick={exportCsv} disabled={!rows.length}><Download size={15} aria-hidden="true" /> Exporter en CSV</button>}>
      <Alert error={error} />
      {!data ? <Loading /> : rows.length ? (
        <Table head={["Formateur", "Formations", "Cohortes", "Étudiants", "Progression moyenne", "Contenus publiés"]}>
          {rows.map((r) => <tr key={r.t.id}><td data-label="Formateur"><strong>{r.t.name}</strong><br /><small className="adm-muted">{r.t.email}</small></td><td data-label="Formations">{r.formations}</td><td data-label="Cohortes">{r.cohorts}</td><td data-label="Étudiants">{r.students}</td><td data-label="Progression"><Pct value={r.progress} /></td><td data-label="Contenus">{r.activity}</td></tr>)}
        </Table>
      ) : <Empty>Aucun formateur pour le moment.</Empty>}
    </Card>
  );
}

// ---------- F. Évaluations ----------

function CohortSelect({ value, onChange, cohorts }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} required aria-label="Cohorte">
      <option value="">Choisir une cohorte…</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
}

export function Assignments() {
  const { data, error, reload, setError } = useLoad(async () => ({ r: (await listAllResourcesApi()).resources, c: (await listCohortsApi()).cohorts }));
  const [form, setForm] = useState({ cohort: "", title: "", due_date: "", description: "", url: "" });
  const [notice, setNotice] = useState("");
  const list = (data?.r || []).filter((r) => r.type === "devoir");
  const open = (data?.c || []).filter((c) => c.status !== "archivee");
  async function submit(e) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      await createResourceApi(Number(form.cohort), { type: "devoir", title: form.title, description: form.description, url: form.url || null, due_date: form.due_date || null });
      setNotice("Devoir publié dans la cohorte."); setForm({ cohort: "", title: "", due_date: "", description: "", url: "" }); reload();
    } catch (err) { setError(err.message); }
  }
  async function remove(r) {
    if (!window.confirm(`Supprimer le devoir « ${r.title} » ?`)) return;
    try { await deleteResourceApi(r.cohort_id, r.id); reload(); } catch (err) { setError(err.message); }
  }
  return (
    <>
      <Notice text={notice} /><Alert error={error} />
      <Card title="Publier un devoir" subtitle="Le devoir est visible par les étudiants confirmés de la cohorte">
        <form className="adm-form" onSubmit={submit}>
          <CohortSelect value={form.cohort} onChange={(v) => setForm({ ...form, cohort: v })} cohorts={open} />
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Titre du devoir" required maxLength={255} aria-label="Titre" />
          <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} aria-label="Date limite" />
          <input type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="Lien du sujet (facultatif)" aria-label="Lien" />
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Consignes" rows={2} aria-label="Consignes" />
          <button className="adm-btn is-primary" type="submit">Publier</button>
        </form>
      </Card>
      <Card title="Devoirs publiés" subtitle={`${list.length} devoir(s)`}>
        {!data ? <Loading /> : list.length ? (
          <Table head={["Devoir", "Cohorte", "Date limite", "Publié le", ""]}>
            {list.map((r) => <tr key={r.id}><td data-label="Devoir"><strong>{r.title}</strong>{r.description && <><br /><small className="adm-muted">{r.description}</small></>}</td><td data-label="Cohorte"><Link to={`/admin/cohorts/${r.cohort_id}`}>{r.cohort_name}</Link></td><td data-label="Limite">{r.due_date ? formatDate(r.due_date) : "—"}</td><td data-label="Publié">{formatDate(r.created_at)}</td><td><button type="button" className="adm-btn is-danger" onClick={() => remove(r)} aria-label={`Supprimer ${r.title}`}><Trash2 size={14} /></button></td></tr>)}
          </Table>
        ) : <Empty>Aucun devoir publié.</Empty>}
      </Card>
    </>
  );
}

export function Exams() {
  const { data, error, reload, setError } = useLoad(async () => ({ s: (await getCohortCalendarApi()).sessions, c: (await listCohortsApi()).cohorts }));
  const [form, setForm] = useState({ cohort: "", title: "", session_date: "", start_time: "", end_time: "" });
  const [notice, setNotice] = useState("");
  const list = (data?.s || []).filter((s) => s.type === "examen");
  const open = (data?.c || []).filter((c) => c.status !== "archivee");
  async function submit(e) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      await createSessionApi(Number(form.cohort), { type: "examen", title: form.title, session_date: form.session_date, start_time: form.start_time || null, end_time: form.end_time || null });
      setNotice("Examen planifié."); setForm({ cohort: "", title: "", session_date: "", start_time: "", end_time: "" }); reload();
    } catch (err) { setError(err.message); }
  }
  return (
    <>
      <Notice text={notice} /><Alert error={error} />
      <Card title="Planifier un examen" subtitle="Il apparaît dans le calendrier de la cohorte">
        <form className="adm-form" onSubmit={submit}>
          <CohortSelect value={form.cohort} onChange={(v) => setForm({ ...form, cohort: v })} cohorts={open} />
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Intitulé de l’examen" required maxLength={255} aria-label="Intitulé" />
          <input type="date" value={form.session_date} onChange={(e) => setForm({ ...form, session_date: e.target.value })} required aria-label="Date" />
          <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} aria-label="Début" />
          <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} aria-label="Fin" />
          <button className="adm-btn is-primary" type="submit">Planifier</button>
        </form>
      </Card>
      <Card title="Examens planifiés" subtitle={`${list.length} examen(s)`}>
        {!data ? <Loading /> : list.length ? (
          <Table head={["Examen", "Cohorte", "Date", "Horaire", "Formateur"]}>
            {list.map((s) => <tr key={s.id}><td data-label="Examen"><strong>{s.title}</strong></td><td data-label="Cohorte"><Link to={`/admin/cohorts/${s.cohort_id}`}>{s.cohort_name}</Link></td><td data-label="Date">{formatDate(s.session_date)}</td><td data-label="Horaire">{s.start_time ? `${s.start_time}${s.end_time ? `–${s.end_time}` : ""}` : "Journée"}</td><td data-label="Formateur">{s.teacher_name || "—"}</td></tr>)}
          </Table>
        ) : <Empty>Aucun examen planifié.</Empty>}
      </Card>
    </>
  );
}

// ---------- G. Finance (table `payments` : aucune donnée inventée) ----------

const PAY_STATUS = { completed: "Payé", pending: "En attente", failed: "Échoué", refunded: "Remboursé" };
const money = (n, cur = "EUR") => new Intl.NumberFormat("fr-FR", { style: "currency", currency: cur }).format(n || 0);

export function Payments({ mode }) {
  const { data, error } = useLoad(listPaymentsApi);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const all = data?.payments || [];
  const paid = all.filter((p) => p.status === "completed");
  const list = all.filter((p) => (mode === "paiements" ? p.status === "completed" : true) && (!status || p.status === status)
    && `${p.user_name || ""} ${p.user_email || ""} ${p.course_title || ""} ${p.transaction_id || ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const byMonth = useMemo(() => {
    const m = new Map();
    for (const p of paid) { const k = String(p.created_at).slice(0, 7); m.set(k, (m.get(k) || 0) + p.amount); }
    return [...m.entries()].sort().map(([k, total]) => ({ label: new Date(`${k}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" }), total: Math.round(total * 100) / 100 }));
  }, [paid]);
  const note = "Aucun paiement n’est enregistré : la plateforme ne dispose pas encore de passerelle de paiement en ligne. Cette page affichera les paiements dès qu’ils existeront dans la base.";
  const kpis = <Stats items={[["Paiements encaissés", paid.length], ["Montant encaissé", money(paid.reduce((n, p) => n + p.amount, 0))], ["Transactions", all.length], ["En attente / échouées", all.filter((p) => p.status !== "completed" && p.status !== "refunded").length]]} />;
  const exportCsv = () => downloadCsv("paiements.csv", ["Date", "Étudiant", "Email", "Formation", "Montant", "Devise", "Statut", "Transaction"],
    all.map((p) => [p.created_at, p.user_name, p.user_email, p.course_title, p.amount, p.currency, PAY_STATUS[p.status] || p.status, p.transaction_id]));

  if (mode === "rapports") {
    return (
      <>
        <Alert error={error} />{kpis}
        <Card title="Encaissements par mois" actions={<button type="button" className="adm-btn" onClick={exportCsv} disabled={!all.length}><Download size={15} aria-hidden="true" /> Exporter en CSV</button>}>
          {!data ? <Loading /> : byMonth.length ? (
            <div className="adm-chart-box"><ResponsiveContainer width="100%" height="100%"><BarChart data={byMonth} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120,120,120,.25)" /><XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} /><YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip formatter={(v) => money(v)} /><Bar dataKey="total" name="Encaissé" fill="#00f08b" radius={[6, 6, 0, 0]} maxBarSize={44} /></BarChart></ResponsiveContainer></div>
          ) : <Empty>{note}</Empty>}
        </Card>
      </>
    );
  }
  if (mode === "historique") {
    const groups = [...list.reduce((m, p) => { const k = String(p.created_at).slice(0, 7); (m.get(k) || m.set(k, []).get(k)).push(p); return m; }, new Map()).entries()];
    return (
      <>
        <Alert error={error} />
        <Card title="Historique des paiements" subtitle="Du plus récent au plus ancien" actions={<SearchBox value={q} onChange={setQ} placeholder="Étudiant, formation…" />}>
          {!data ? <Loading /> : groups.length ? groups.map(([k, items]) => (
            <section key={k} className="adm-month">
              <h3>{new Date(`${k}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })} <small>{money(items.filter((p) => p.status === "completed").reduce((n, p) => n + p.amount, 0))}</small></h3>
              <Table head={["Date", "Étudiant", "Formation", "Montant", "Statut"]}>
                {items.map((p) => <tr key={p.id}><td data-label="Date">{formatDate(p.created_at)}</td><td data-label="Étudiant">{p.user_name || "Compte supprimé"}</td><td data-label="Formation">{p.course_title || "—"}</td><td data-label="Montant">{money(p.amount, p.currency)}</td><td data-label="Statut">{PAY_STATUS[p.status] || p.status}</td></tr>)}
              </Table>
            </section>
          )) : <Empty>{note}</Empty>}
        </Card>
      </>
    );
  }
  return (
    <>
      <Alert error={error} />{mode === "paiements" && kpis}
      <Card title={mode === "paiements" ? "Paiements encaissés" : "Transactions"} subtitle={mode === "paiements" ? "Paiements au statut « payé »" : "Toutes les transactions, avec leur référence"}
        actions={<div className="adm-filters"><SearchBox value={q} onChange={setQ} placeholder="Rechercher…" />{mode === "transactions" && <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Statut"><option value="">Tous les statuts</option>{Object.entries(PAY_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</div>}>
        {!data ? <Loading /> : list.length ? (
          <Table head={mode === "paiements" ? ["Date", "Étudiant", "Formation", "Montant"] : ["Date", "Référence", "Étudiant", "Montant", "Statut"]}>
            {list.map((p) => mode === "paiements"
              ? <tr key={p.id}><td data-label="Date">{formatDate(p.created_at)}</td><td data-label="Étudiant">{p.user_name || "Compte supprimé"}</td><td data-label="Formation">{p.course_title || "—"}</td><td data-label="Montant">{money(p.amount, p.currency)}</td></tr>
              : <tr key={p.id}><td data-label="Date">{formatDate(p.created_at)}</td><td data-label="Référence"><code>{p.transaction_id || `#${p.id}`}</code></td><td data-label="Étudiant">{p.user_name || "Compte supprimé"}</td><td data-label="Montant">{money(p.amount, p.currency)}</td><td data-label="Statut">{PAY_STATUS[p.status] || p.status}</td></tr>)}
          </Table>
        ) : <Empty>{note}</Empty>}
      </Card>
    </>
  );
}

// ---------- H. Communication ----------

export function Announcements() {
  const { data, error, reload, setError } = useLoad(async () => ({ a: (await listAllAnnouncementsApi()).announcements, c: (await listCohortsApi()).cohorts }));
  const [form, setForm] = useState({ cohort: "", title: "", content: "" });
  const [notice, setNotice] = useState("");
  const open = (data?.c || []).filter((c) => c.status !== "archivee");
  async function submit(e) {
    e.preventDefault(); setError(""); setNotice("");
    try { await createAnnouncementApi(Number(form.cohort), { title: form.title, content: form.content }); setNotice("Annonce publiée."); setForm({ cohort: "", title: "", content: "" }); reload(); }
    catch (err) { setError(err.message); }
  }
  return (
    <>
      <Notice text={notice} /><Alert error={error} />
      <Card title="Publier une annonce" subtitle="Visible par les étudiants confirmés et les formateurs de la cohorte">
        <form className="adm-form" onSubmit={submit}>
          <CohortSelect value={form.cohort} onChange={(v) => setForm({ ...form, cohort: v })} cohorts={open} />
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Titre" required maxLength={255} aria-label="Titre" />
          <textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="Message" rows={3} required maxLength={5000} aria-label="Message" />
          <button className="adm-btn is-primary" type="submit">Publier</button>
        </form>
      </Card>
      <Card title="Annonces publiées">
        {!data ? <Loading /> : data.a?.length ? (
          <ul className="adm-feed">
            {data.a.map((a) => <li key={a.id}><strong>{a.title}</strong><p>{a.content}</p><small>{a.cohort_name} · {a.author_name || "—"} · {formatDate(a.created_at)}</small></li>)}
          </ul>
        ) : <Empty>Aucune annonce publiée.</Empty>}
      </Card>
    </>
  );
}

// ---------- I. Rapports ----------

export function ReportFormations({ courses, enrollments }) {
  const { data } = useLoad(async () => (await listCohortsApi()).cohorts);
  const rows = courses.map((c) => {
    const mine = enrollments.filter((e) => String(e.course_title) === c.title);
    return { c, count: mine.length, done: mine.filter((e) => e.completed).length, progress: avg(mine.map((e) => Number(e.progress || 0))), cohorts: (data || []).filter((x) => x.course_key === c.id).length };
  });
  const exportCsv = () => downloadCsv("rapport-formations.csv", ["Formation", "Catégorie", "Formateur", "Publiée", "Inscriptions", "Terminées", "Progression moyenne (%)", "Cohortes"],
    rows.map((r) => [r.c.title, r.c.category, r.c.instructor, r.c.isPublished === false ? "Non" : "Oui", r.count, r.done, r.progress ?? "", r.cohorts]));
  return (
    <Card title="Rapports des formations" subtitle="Inscriptions individuelles, progression et cohortes par formation"
      actions={<button type="button" className="adm-btn" onClick={exportCsv} disabled={!rows.length}><Download size={15} aria-hidden="true" /> Exporter en CSV</button>}>
      {rows.length ? (
        <Table head={["Formation", "Statut", "Inscriptions", "Terminées", "Progression moyenne", "Cohortes"]}>
          {rows.map((r) => <tr key={r.c.id}><td data-label="Formation"><strong>{r.c.title}</strong><br /><small className="adm-muted">{r.c.category} · {r.c.instructor}</small></td><td data-label="Statut">{r.c.isPublished === false ? "Brouillon" : "Publiée"}</td><td data-label="Inscriptions">{r.count}</td><td data-label="Terminées">{r.done}</td><td data-label="Progression"><Pct value={r.progress} /></td><td data-label="Cohortes">{r.cohorts}</td></tr>)}
        </Table>
      ) : <Empty>Aucune formation dans le catalogue.</Empty>}
    </Card>
  );
}

export function ReportStudents({ users, enrollments }) {
  const { data: ms } = useLoad(listMembershipsApi);
  const { data: qr } = useLoad(listQuizResultsApi);
  const rows = students(users).map((s) => {
    const mine = enrollments.filter((e) => e.user_id === s.id);
    const quiz = (qr?.results || []).filter((r) => r.user_id === s.id && r.score !== null).map((r) => r.score);
    return { s, formations: mine.length, progress: avg(mine.map((e) => Number(e.progress || 0))), cohorts: (ms?.memberships || []).filter((m) => m.student_id === s.id && m.status === "confirmee").length, quiz: avg(quiz) };
  });
  const exportCsv = () => downloadCsv("rapport-etudiants.csv", ["Étudiant", "Email", "Inscrit le", "Formations", "Progression moyenne (%)", "Cohortes", "Score moyen aux quiz (%)"],
    rows.map((r) => [r.s.name, r.s.email, r.s.created_at, r.formations, r.progress ?? "", r.cohorts, r.quiz ?? ""]));
  return (
    <Card title="Rapports des étudiants" subtitle="Synthèse par étudiant"
      actions={<button type="button" className="adm-btn" onClick={exportCsv} disabled={!rows.length}><Download size={15} aria-hidden="true" /> Exporter en CSV</button>}>
      {rows.length ? (
        <Table head={["Étudiant", "Formations", "Progression", "Cohortes", "Score moyen aux quiz"]}>
          {rows.map((r) => <tr key={r.s.id}><td data-label="Étudiant"><strong>{r.s.name}</strong><br /><small className="adm-muted">{r.s.email}</small></td><td data-label="Formations">{r.formations}</td><td data-label="Progression"><Pct value={r.progress} /></td><td data-label="Cohortes">{r.cohorts}</td><td data-label="Quiz"><Pct value={r.quiz} /></td></tr>)}
        </Table>
      ) : <Empty>Aucun étudiant.</Empty>}
    </Card>
  );
}

export function ExportData({ users, courses, enrollments }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = (key, fn) => async () => { setError(""); setBusy(key); try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(""); } };
  const items = [
    ["Étudiants", "Comptes étudiants et date d’inscription", () => downloadCsv("etudiants.csv", ["Nom", "Email", "Inscrit le"], students(users).map((u) => [u.name, u.email, u.created_at]))],
    ["Formateurs", "Comptes formateurs", () => downloadCsv("formateurs.csv", ["Nom", "Email", "Créé le"], teachers(users).map((u) => [u.name, u.email, u.created_at]))],
    ["Formations", "Catalogue des formations (enregistré dans ce navigateur)", () => downloadCsv("formations.csv", ["Titre", "Catégorie", "Formateur", "Niveau", "Durée", "Publiée"], courses.map((c) => [c.title, c.category, c.instructor, c.level, c.duration, c.isPublished === false ? "Non" : "Oui"]))],
    ["Inscriptions aux formations", "Inscriptions individuelles et progression", () => downloadCsv("inscriptions.csv", ["Étudiant", "Email", "Formation", "Progression (%)", "Terminée", "Inscrit le"], enrollments.map((e) => [e.student_name, e.student_email, e.course_title, e.progress, e.completed ? "Oui" : "Non", e.enrolled_at]))],
    ["Cohortes", "Toutes les cohortes", async () => downloadCsv("cohortes.csv", ["Nom", "Type", "Statut", "Formation", "Formateur", "Début", "Fin", "Capacité", "Inscrits", "Demandes en attente"], (await listCohortsApi()).cohorts.map((c) => [c.name, c.type, c.display_status, c.course_title, c.teacher_name, c.start_date, c.end_date, c.capacity, c.student_count, c.pending_count]))],
    ["Inscriptions aux cohortes", "Demandes et inscriptions, tous statuts", async () => downloadCsv("inscriptions-cohortes.csv", ["Étudiant", "Email", "Cohorte", "Statut", "Demandée le", "Progression (%)"], (await listMembershipsApi()).memberships.map((m) => [m.student_name, m.student_email, m.cohort_name, ENROLL_LABELS[m.status] || m.status, m.enrolled_at, m.progress ?? ""]))],
    ["Résultats de quiz", "Toutes les tentatives conservées", async () => downloadCsv("resultats-quiz.csv", ["Étudiant", "Email", "Formation", "Quiz", "Score (%)", "Date"], (await listQuizResultsApi()).results.map((r) => [r.user_name, r.user_email, r.course_title, r.quiz_title, r.score, r.date]))],
    ["Paiements", "Paiements enregistrés", async () => downloadCsv("paiements.csv", ["Date", "Étudiant", "Formation", "Montant", "Statut", "Transaction"], (await listPaymentsApi()).payments.map((p) => [p.created_at, p.user_name, p.course_title, p.amount, p.status, p.transaction_id]))],
  ];
  return (
    <Card title="Exportation des données" subtitle="Fichiers CSV (compatibles Excel) générés à partir des données réelles">
      <Alert error={error} />
      <ul className="adm-exports">
        {items.map(([label, hint, fn]) => (
          <li key={label}><div><strong>{label}</strong><small>{hint}</small></div><button type="button" className="adm-btn" disabled={busy === label} onClick={run(label, fn)}><Download size={15} aria-hidden="true" /> {busy === label ? "Export…" : "Exporter"}</button></li>
        ))}
      </ul>
    </Card>
  );
}

// ---------- J. Paramètres ----------

export function AdminProfile() {
  const { user } = useAuth();
  return (
    <Card title="Profil administrateur" subtitle="Compte connecté">
      <dl className="adm-dl">
        <div><dt>Nom</dt><dd>{user?.name || "—"}</dd></div>
        <div><dt>Adresse e-mail</dt><dd>{user?.email || "—"}</dd></div>
        <div><dt>Rôle</dt><dd>Administrateur</dd></div>
      </dl>
      <Link className="adm-btn is-primary" to="/profil">Modifier mon profil</Link>
    </Card>
  );
}

const ROLE_ROWS = [["ADMIN", "Administrateur", "Accès complet à l’administration."], ["TEACHER", "Formateur", "Ses cohortes, formations et contenus pédagogiques."], ["STUDENT", "Étudiant", "Catalogue, ses formations, ses cohortes."]];
export function Roles({ users }) {
  return (
    <>
      <Card title="Rôles de la plateforme" subtitle="Nombre de comptes par rôle">
        <Table head={["Rôle", "Description", "Comptes"]}>
          {ROLE_ROWS.map(([id, label, desc]) => <tr key={id}><td data-label="Rôle"><strong>{label}</strong></td><td data-label="Description">{desc}</td><td data-label="Comptes">{users.filter((u) => u.role === id).length}</td></tr>)}
        </Table>
      </Card>
      <NotImplemented title="Modification du rôle d’un compte" missing="L’API ne propose pas encore de changement de rôle : les comptes formateurs se créent depuis « Ajouter un formateur », les étudiants s’inscrivent eux-mêmes et le compte administrateur est protégé." />
    </>
  );
}

const PERMS = [
  ["Gérer les cohortes (création, modification, archivage)", true, false, false],
  ["Valider ou refuser une demande d’inscription", true, false, false],
  ["Consulter ses cohortes et leurs étudiants", true, true, false],
  ["Publier séances, annonces, devoirs dans une cohorte", true, true, false],
  ["Saisir la progression des étudiants", true, true, false],
  ["Rejoindre une cohorte", false, false, true],
  ["Gérer les comptes formateurs", true, false, false],
  ["Consulter les statistiques et les paiements", true, false, false],
  ["S’inscrire à une formation et suivre les cours", true, true, true],
];
export function Permissions() {
  const mark = (v) => (v ? <span className="adm-yes" aria-label="Autorisé">✔</span> : <span className="adm-no" aria-label="Non autorisé">—</span>);
  return (
    <Card title="Permissions par rôle" subtitle="Lecture seule : ces règles sont appliquées par le serveur à chaque requête">
      <Table head={["Action", "Administrateur", "Formateur", "Étudiant"]}>
        {PERMS.map(([label, a, t, s]) => <tr key={label}><td data-label="Action">{label}</td><td data-label="Administrateur">{mark(a)}</td><td data-label="Formateur">{mark(t)}</td><td data-label="Étudiant">{mark(s)}</td></tr>)}
      </Table>
      <p className="adm-muted adm-foot">La modification des permissions depuis l’interface n’est pas encore disponible : elles sont définies dans le code du serveur.</p>
    </Card>
  );
}

export function NotFoundAdmin() {
  return (
    <Card title="Page introuvable">
      <Empty>Cette page n’existe pas dans l’administration.</Empty>
      <Link className="adm-btn is-primary" to="/admin">Retour au tableau de bord</Link>
    </Card>
  );
}

// ---------- Journaux de sécurité (administrateurs) ----------

const EVENT_LABELS = {
  login_success: "Connexion réussie", login_failed: "Connexion échouée", login_blocked: "Connexion bloquée (trop d’échecs)", logout: "Déconnexion", logout_all: "Toutes les sessions fermées",
  register: "Inscription", password_changed: "Mot de passe modifié", password_change_failed: "Changement de mot de passe refusé", password_reset_requested: "Réinitialisation demandée",
  password_reset_completed: "Mot de passe réinitialisé", password_reset_failed: "Réinitialisation refusée", email_verified: "E-mail confirmé", access_denied: "Accès refusé",
  rate_limit_exceeded: "Limite de requêtes dépassée", server_error: "Erreur serveur", admin_action: "Action administrative",
};
const SEVERITY = { info: "Information", warning: "Avertissement", critical: "Critique" };

export function SecurityLogs() {
  const [filters, setFilters] = useState({ event: "", severity: "", q: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(() => listSecurityLogsApi({ ...filters, page }), [filters, page]);
  const set = (key) => (e) => { setPage(1); setFilters({ ...filters, [key]: e.target.value }); };
  const pages = data?.total ? Math.ceil(data.total / data.pageSize) : 1;
  const detail = (d) => (d ? Object.entries(d).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ") : "");
  return (
    <>
      <Alert error={error} />
      <Card title="Journaux de sécurité" subtitle="Connexions, échecs, changements de mot de passe, accès refusés et actions administratives. Aucun mot de passe, jeton ni secret n’est enregistré."
        actions={<div className="adm-filters">
          <SearchBox value={filters.q} onChange={(v) => { setPage(1); setFilters({ ...filters, q: v }); }} placeholder="E-mail ou adresse IP…" />
          <select value={filters.event} onChange={set("event")} aria-label="Événement"><option value="">Tous les événements</option>{(data?.events || []).map((e) => <option key={e.event} value={e.event}>{EVENT_LABELS[e.event] || e.event} ({e.n})</option>)}</select>
          <select value={filters.severity} onChange={set("severity")} aria-label="Gravité"><option value="">Toutes les gravités</option>{Object.entries(SEVERITY).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input type="date" value={filters.from} onChange={set("from")} aria-label="Du" />
          <input type="date" value={filters.to} onChange={set("to")} aria-label="Au" />
        </div>}>
        {!data ? <Loading /> : data.logs?.length ? (
          <>
            <Table head={["Date", "Événement", "Gravité", "Utilisateur", "Adresse IP", "Détails"]}>
              {data.logs.map((l) => (
                <tr key={l.id}>
                  <td data-label="Date">{new Date(l.created_at).toLocaleString("fr-FR")}</td>
                  <td data-label="Événement"><strong>{EVENT_LABELS[l.event] || l.event}</strong></td>
                  <td data-label="Gravité"><span className={`adm-sev is-${l.severity}`}>{SEVERITY[l.severity] || l.severity}</span></td>
                  <td data-label="Utilisateur">{l.user_email || "—"}</td>
                  <td data-label="IP">{l.ip || "—"}</td>
                  <td data-label="Détails"><small className="adm-muted">{detail(l.details)}</small></td>
                </tr>
              ))}
            </Table>
            <div className="adm-pager">
              <button type="button" className="adm-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
              <span>Page {page} / {pages} · {data.total} événement(s)</span>
              <button type="button" className="adm-btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant</button>
            </div>
          </>
        ) : <Empty>Aucun événement pour ces critères.</Empty>}
      </Card>
    </>
  );
}
