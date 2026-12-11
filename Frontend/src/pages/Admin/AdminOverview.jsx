import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Award,
  CheckCircle2,
  Download,
  ClipboardCheck,
  Tags,
  ChevronRight,
  FileClock,
  GraduationCap,
  Layers3,
  Presentation,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const PERIODS = [
  { id: "30d", label: "30 jours" },
  { id: "6m", label: "6 mois" },
  { id: "12m", label: "12 mois" },
];

const dateOf = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

export const formatDate = (value) => {
  const date = dateOf(value);
  return date ? date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—";
};

function buildSeries(period, users, enrollments, courses) {
  const now = new Date();
  const buckets = [];
  if (period === "30d") {
    for (let i = 29; i >= 0; i -= 1) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      buckets.push({ key: day.toDateString(), label: `${day.getDate()} ${MONTHS[day.getMonth()]}`, day });
    }
  } else {
    const count = period === "6m" ? 6 : 12;
    for (let i = count - 1; i >= 0; i -= 1) {
      const month = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({ key: `${month.getFullYear()}-${month.getMonth()}`, label: MONTHS[month.getMonth()], month });
    }
  }
  const keyOf = (date) => (period === "30d" ? date.toDateString() : `${date.getFullYear()}-${date.getMonth()}`);
  const series = buckets.map(({ key, label }) => ({ key, name: label, inscriptions: 0, apprenants: 0, formations: 0 }));
  const index = new Map(series.map((row) => [row.key, row]));
  enrollments.forEach((item) => { const d = dateOf(item.enrolled_at); const row = d && index.get(keyOf(d)); if (row) row.inscriptions += 1; });
  users.filter((u) => u.role === "STUDENT").forEach((item) => { const d = dateOf(item.created_at); const row = d && index.get(keyOf(d)); if (row) row.apprenants += 1; });
  courses.forEach((item) => { const d = dateOf(item.createdAt); const row = d && index.get(keyOf(d)); if (row) row.formations += 1; });
  return series;
}

// Variation entre la période courante et la précédente (null si aucune base de comparaison).
function trend(items, getDate, days = 30) {
  const now = Date.now();
  const span = days * 86400000;
  let current = 0;
  let previous = 0;
  items.forEach((item) => {
    const d = dateOf(getDate(item));
    if (!d) return;
    const age = now - d.getTime();
    if (age >= 0 && age < span) current += 1;
    else if (age >= span && age < span * 2) previous += 1;
  });
  if (!previous) return current ? { value: current, label: `+${current} ce mois` } : null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return { value: pct, label: `${pct > 0 ? "+" : ""}${pct} %` };
}

function StatCard({ icon: Icon, label, value, to, change, hint }) {
  if (change && change.value === 0) change = null;
  const positive = change && change.value >= 0;
  return (
    <Link className="adm-stat" to={to}>
      <span className="adm-stat-icon"><Icon size={18} /></span>
      <span className="adm-stat-label">{label}</span>
      <strong className="adm-stat-value">{value}</strong>
      {change ? (
        <span className={`adm-stat-change ${positive ? "is-up" : "is-down"}`}>
          {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{change.label}
        </span>
      ) : <span className="adm-stat-hint">{hint || "\u00a0"}</span>}
    </Link>
  );
}

export default function AdminOverview({ stats: serverStats, courses, users, enrollments, serverError, loading }) {
  const [period, setPeriod] = useState("6m");

  const students = users.filter((u) => u.role === "STUDENT");
  const teachers = users.filter((u) => u.role === "TEACHER");
  const published = courses.filter((c) => c.isPublished !== false);
  const drafts = courses.length - published.length;
  const lessons = courses.reduce((total, c) => total + (c.modules || []).reduce((sum, m) => sum + (m.chapters?.length || 0), 0), 0);
  const completion = enrollments.length
    ? Math.round(enrollments.reduce((sum, e) => sum + Number(e.progress || 0), 0) / enrollments.length)
    : null;

  const series = useMemo(() => buildSeries(period, users, enrollments, courses), [period, users, enrollments, courses]);
  const hasChartData = series.some((row) => row.inscriptions || row.apprenants || row.formations);

  const recentCourses = [...courses]
    .sort((a, b) => (dateOf(b.createdAt || b.firstSeenAt)?.getTime() || 0) - (dateOf(a.createdAt || a.firstSeenAt)?.getTime() || 0))
    .slice(0, 5);
  const latestEnrollments = enrollments.slice(0, 5);
  const topCourses = Object.values(enrollments.reduce((acc, e) => {
    const row = acc[e.course_id] || (acc[e.course_id] = { id: e.course_id, title: e.course_title, count: 0, progress: 0 });
    row.count += 1; row.progress += Number(e.progress || 0);
    return acc;
  }, {})).sort((a, b) => b.count - a.count).slice(0, 5);
  const categoryCount = new Set(courses.map((c) => c.category).filter(Boolean)).size;

  const activities = [
    ...users.map((u) => ({
      id: `u-${u.id}`,
      date: dateOf(u.created_at),
      icon: u.role === "TEACHER" ? Presentation : UserPlus,
      text: `${u.name} a rejoint la plateforme (${u.role === "TEACHER" ? "formateur" : u.role === "ADMIN" ? "administrateur" : "étudiant"})`,
    })),
    ...enrollments.map((e) => ({
      id: `e-${e.id}`,
      date: dateOf(e.enrolled_at),
      icon: GraduationCap,
      text: `${e.student_name} s’est inscrit à « ${e.course_title} »`,
    })),
    ...courses.filter((c) => c.createdAt).map((c) => ({
      id: `c-${c.id}`,
      date: dateOf(c.createdAt),
      icon: BookOpen,
      text: `Formation « ${c.title} » ajoutée au catalogue`,
    })),
  ]
    .filter((a) => a.date)
    .sort((a, b) => b.date - a.date)
    .slice(0, 6);

  const stats = [
    { icon: Users, label: "Étudiants", value: students.length, to: "/admin/students", change: trend(students, (u) => u.created_at), hint: serverError ? "Serveur indisponible" : "" },
    { icon: Presentation, label: "Formateurs", value: teachers.length, to: "/admin/users", change: trend(teachers, (u) => u.created_at), hint: serverError ? "Serveur indisponible" : "" },
    { icon: BookOpen, label: "Formations", value: courses.length, to: "/admin/formations", change: trend(courses, (c) => c.createdAt) },
    { icon: Layers3, label: "Cours (chapitres)", value: lessons, to: "/admin/courses" },
    { icon: GraduationCap, label: "Inscriptions", value: enrollments.length, to: "/admin/enrollments", change: trend(enrollments, (e) => e.enrolled_at), hint: serverError ? "Serveur indisponible" : "" },
    { icon: CheckCircle2, label: "Formations publiées", value: published.length, to: "/admin/formations", hint: `${courses.length ? Math.round((published.length / courses.length) * 100) : 0} % du catalogue` },
    { icon: FileClock, label: "Brouillons à publier", value: drafts, to: "/admin/formations", hint: drafts ? "En attente de validation" : "Rien en attente" },
    { icon: TrendingUp, label: "Progression moyenne", value: completion === null ? "—" : `${completion} %`, to: "/admin/reports", hint: completion === null ? "Aucune inscription" : "Sur toutes les inscriptions" },
    { icon: Tags, label: "Catégories", value: categoryCount, to: "/admin/categories", hint: "Utilisées par le catalogue" },
    { icon: ClipboardCheck, label: "Quiz passés", value: serverStats ? serverStats.quizAttempts : "—", to: "/admin/quizzes", hint: serverStats ? `Par ${serverStats.quizStudents} étudiant(s)` : "Serveur indisponible" },
    { icon: TrendingUp, label: "Taux de réussite aux quiz", value: serverStats ? (serverStats.quizPassRate === null ? "—" : `${serverStats.quizPassRate} %`) : "—", to: "/admin/quizzes", hint: serverStats ? (serverStats.quizPassRate === null ? "Aucun quiz passé" : `Score ≥ ${serverStats.quizPassScore} % · moyenne ${serverStats.quizAvgScore} %`) : "Serveur indisponible" },
    { icon: Download, label: "Ressources téléchargées", value: serverStats ? serverStats.resourceDownloads : "—", to: "/admin/reports", hint: serverStats ? "Supports de cours" : "Serveur indisponible" },
    { icon: Award, label: "Certificats délivrés", value: serverStats ? serverStats.certificates : "—", to: "/admin/certificates", hint: serverStats ? "Enregistrés en base" : "Serveur indisponible" },
  ];

  return (
    <div className="adm-overview">
      {serverError && <p className="adm-alert" role="alert">Les données du serveur sont indisponibles ({serverError}). Seules les données du catalogue local sont affichées.</p>}

      <section className="adm-stats" aria-label="Indicateurs clés">
        {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </section>

      <section className="adm-grid">
        <article className="adm-card adm-chart-card">
          <header className="adm-card-head">
            <div><h2>Évolution de la plateforme</h2><p>Inscriptions, nouveaux étudiants et formations créées</p></div>
            <div className="adm-segmented" role="group" aria-label="Période">
              {PERIODS.map((item) => (
                <button type="button" key={item.id} className={period === item.id ? "is-active" : ""} aria-pressed={period === item.id} onClick={() => setPeriod(item.id)}>{item.label}</button>
              ))}
            </div>
          </header>
          <div className="adm-chart">
            {loading ? <p className="adm-empty">Chargement des données…</p> : hasChartData ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#e0e0e0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#5c5c5c" }} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#5c5c5c" }} />
                  <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e0e0e0", fontSize: 12 }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Area type="monotone" dataKey="inscriptions" name="Inscriptions" stroke="#007a42" fill="#00f08b" fillOpacity={0.25} strokeWidth={2} />
                  <Area type="monotone" dataKey="apprenants" name="Nouveaux étudiants" stroke="#0a0a0a" fill="#0a0a0a" fillOpacity={0.08} strokeWidth={2} />
                  <Area type="monotone" dataKey="formations" name="Formations créées" stroke="#9a9a9a" fill="#9a9a9a" fillOpacity={0.1} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <p className="adm-empty">Aucune activité enregistrée sur cette période.</p>}
          </div>
        </article>

        <article className="adm-card">
          <header className="adm-card-head"><div><h2>Activités récentes</h2><p>Dernières actions enregistrées</p></div></header>
          {activities.length ? (
            <ul className="adm-activity">
              {activities.map(({ id, icon: Icon, text, date }) => (
                <li key={id}><span className="adm-activity-icon"><Icon size={15} /></span><div><p>{text}</p><small>{formatDate(date)}</small></div></li>
              ))}
            </ul>
          ) : <p className="adm-empty">Aucune activité pour le moment.</p>}
        </article>
      </section>

      <section className="adm-grid adm-grid-even">
        <article className="adm-card">
          <header className="adm-card-head">
            <div><h2>Formations les plus suivies</h2><p>Classées par nombre d’inscriptions</p></div>
            <Link className="adm-link" to="/admin/reports">Rapports <ChevronRight size={14} /></Link>
          </header>
          {topCourses.length ? (
            <ul className="adm-list">
              {topCourses.map((c) => (
                <li key={c.id}>
                  <div><strong>{c.title}</strong><small>{c.count} inscription(s) · progression moyenne {Math.round(c.progress / c.count)} %</small></div>
                  <span className="adm-list-meta">{c.count}</span>
                </li>
              ))}
            </ul>
          ) : <p className="adm-empty">{serverError ? "Serveur indisponible." : "Aucune inscription pour le moment."}</p>}
        </article>
        <article className="adm-card">
          <header className="adm-card-head"><div><h2>Paiements</h2><p>Transactions enregistrées</p></div></header>
          {serverStats ? (
            serverStats.payments ? <p className="adm-empty"><strong>{serverStats.payments} paiement(s) · {serverStats.paymentsAmount.toLocaleString("fr-FR")} €</strong></p>
              : <p className="adm-empty">Aucun paiement enregistré : les formations sont gratuites pour le moment.</p>
          ) : <p className="adm-empty">Serveur indisponible.</p>}
        </article>
      </section>

      <section className="adm-grid adm-grid-even">
        <article className="adm-card">
          <header className="adm-card-head">
            <div><h2>Formations récentes</h2><p>Les dernières formations du catalogue</p></div>
            <Link className="adm-link" to="/admin/formations">Tout voir <ChevronRight size={14} /></Link>
          </header>
          {recentCourses.length ? (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead><tr><th>Formation</th><th>Formateur</th><th>Catégorie</th><th>Ajoutée le</th><th>Statut</th><th><span className="sr-only">Action</span></th></tr></thead>
                <tbody>
                  {recentCourses.map((course) => (
                    <tr key={course.id}>
                      <td data-label="Formation"><strong>{course.title}</strong></td>
                      <td data-label="Formateur">{course.instructor || "—"}</td>
                      <td data-label="Catégorie">{course.category || "—"}</td>
                      <td data-label="Ajoutée le">{formatDate(course.createdAt || course.firstSeenAt)}</td>
                      <td data-label="Statut"><span className={`adm-badge ${course.isPublished === false ? "is-draft" : "is-ok"}`}>{course.isPublished === false ? "Brouillon" : "Publiée"}</span></td>
                      <td><Link className="adm-link" to="/admin/formations">Gérer</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="adm-empty">Aucune formation dans le catalogue.</p>}
        </article>

        <article className="adm-card">
          <header className="adm-card-head">
            <div><h2>Dernières inscriptions</h2><p>Les inscriptions les plus récentes</p></div>
            <Link className="adm-link" to="/admin/enrollments">Tout voir <ChevronRight size={14} /></Link>
          </header>
          {latestEnrollments.length ? (
            <ul className="adm-list">
              {latestEnrollments.map((e) => (
                <li key={e.id}>
                  <span className="adm-avatar" aria-hidden="true">{(e.student_name || "?").slice(0, 1).toUpperCase()}</span>
                  <div><strong>{e.student_name}</strong><small>{e.course_title}</small></div>
                  <span className="adm-list-meta">{formatDate(e.enrolled_at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="adm-empty">{serverError ? "Serveur indisponible." : "Aucune inscription pour le moment."}</p>}
        </article>
      </section>
    </div>
  );
}
