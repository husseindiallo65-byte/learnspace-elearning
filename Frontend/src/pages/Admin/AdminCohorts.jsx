import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Archive, Plus, Search, Trash2 } from "lucide-react";
import { Bar as RBar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  coverSrc,
  createCohortApi,
  deleteCohortApi,
  deleteCoverApi,
  uploadCoverApi,
  listCohortsApi,
  updateCohortApi,
} from "../../utils/apiCohorts.js";
import CohortDetail from "../../components/cohorts/CohortDetail.jsx";
import { CohortArchive, CohortCalendar, CohortRequests, CohortStatsPage, CohortStudents } from "./AdminCohortPages.jsx";
import { cohortPageFromPath, notifyCohortsChanged } from "./cohortPages.js";
import ImageCropper from "../../components/cohorts/ImageCropper.jsx";
import { CohortCard, DISPLAY_LABELS, JOIN_MODE_LABELS, STATUS_LABELS, TYPE_LABELS } from "../../components/cohorts/cohortUi.jsx";
import "../../components/cohorts/cohorts.css";

const emptyForm = {
  name: "", description: "", type: "permanent", course_key: "", teacher_id: "",
  start_date: "", end_date: "", capacity: 30, status: "brouillon",
  registrations_open: true, auto_close_registrations: false, registration_deadline: "",
  join_mode: "direct", price: 0, program: "", conditions: "", teacher_ids: [],
};

const shortName = (name) => (name.length > 18 ? `${name.slice(0, 17)}…` : name);

function Chart({ title, subtitle, data, dataKey, unit, color = "#00f08b", extra }) {
  return (
    <article className="co-card">
      <div className="co-head"><div><h3>{title}</h3><p className="co-sub">{subtitle}</p></div></div>
      <div className="co-chart">
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120,120,120,.25)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} tickLine={false} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v, n) => [`${v}${unit || ""}`, n]} labelFormatter={(_, p) => p?.[0]?.payload?.name} />
              <RBar dataKey={dataKey} name={title} fill={color} radius={[6, 6, 0, 0]} maxBarSize={44} />
              {extra}
            </BarChart>
          </ResponsiveContainer>
        ) : <p className="co-chart-empty">Pas encore de données à afficher.</p>}
      </div>
    </article>
  );
}

function Stats({ stats }) {
  const t = stats.totals;
  const rows = stats.cohorts.map((c) => ({ ...c, label: shortName(c.name) }));
  const kpis = [
    ["Cohortes", t.total], ["Actives", t.actives], ["Permanentes", t.permanent], ["Durée déterminée", t.fixed],
    ["Étudiants inscrits", t.students], ["Demandes en attente", t.pending], ["Cohortes complètes", t.completes], ["Places disponibles", t.places_left],
    ["Progression moyenne", t.avg_progress === null ? "—" : `${t.avg_progress} %`],
  ];
  return (
    <>
      <div className="co-kpis">{kpis.map(([label, value]) => <div className="co-kpi" key={label}><span>{label}</span><b>{value}</b></div>)}</div>
      <div className="co-charts">
        <Chart title="Inscriptions par cohorte" subtitle="Étudiants inscrits" data={rows} dataKey="student_count" />
        <Chart title="Progression des étudiants" subtitle="Progression moyenne saisie par les formateurs" unit=" %" color="#2a6f9a"
          data={rows.filter((r) => r.avg_progress !== null)} dataKey="avg_progress" />
        <Chart title="Résultats aux évaluations" subtitle="Moyenne des quiz de la formation" unit=" %" color="#e08050"
          data={rows.filter((r) => r.quiz_avg !== null)} dataKey="quiz_avg" />
        <Chart title="Cohortes les plus actives" subtitle="Séances, annonces et contenus publiés" color="#5a7f62"
          data={[...rows].filter((r) => r.activity > 0).sort((a, b) => b.activity - a.activity).slice(0, 6)} dataKey="activity" />
      </div>
    </>
  );
}

function CohortForm({ initial, courses, teachers, onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({ ...emptyForm, ...initial, teacher_ids: (initial?.co_teachers || []).map((t) => t.id), price: initial?.price ?? 0 }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cover, setCover] = useState(undefined); // undefined : inchangée ; null : supprimée ; texte : nouvelle image recadrée
  const isEdit = Boolean(initial?.id);
  const coverShown = cover !== undefined ? cover : coverSrc(initial?.cover_url);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const courseOptions = courses.some((c) => c.id === form.course_key) || !form.course_key
    ? courses : [{ id: form.course_key, title: initial?.course_title || form.course_key }, ...courses];

  async function submit(event) {
    event.preventDefault();
    setError("");
    const course = courseOptions.find((c) => c.id === form.course_key);
    const payload = {
      ...form,
      capacity: Number(form.capacity),
      teacher_id: form.teacher_id === "" ? null : Number(form.teacher_id),
      course_key: form.course_key || null,
      course_title: course?.title || null,
      end_date: form.type === "fixed" ? form.end_date : null,
      registration_deadline: form.auto_close_registrations ? form.registration_deadline : null,
      price: Number(form.price) || 0,
      teacher_ids: form.teacher_ids.filter((id) => id !== (form.teacher_id === "" ? null : Number(form.teacher_id))),
    };
    delete payload.cover_url;
    setBusy(true);
    try {
      const data = isEdit ? await updateCohortApi(initial.id, payload) : await createCohortApi(payload);
      let coverError = "";
      try {
        if (typeof cover === "string") await uploadCoverApi(data.cohort.id, cover);
        else if (cover === null && initial?.cover_url) await deleteCoverApi(data.cohort.id);
      } catch (e) { coverError = e.message; }
      onSaved(data.cohort, isEdit, coverError);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <article className="co-card">
      <div className="co-head"><div><h3>{isEdit ? "Modifier la cohorte" : "Nouvelle cohorte"}</h3><p className="co-sub">Les champs marqués * sont obligatoires.</p></div></div>
      <form className="co-form" onSubmit={submit}>
        {error && <p className="co-alert is-error is-wide" role="alert">{error}</p>}
        <div className="is-wide">
          <div className="co-field" style={{ marginBottom: 6 }}><span>Type de cohorte *</span></div>
          <div className="co-type-choice" role="radiogroup" aria-label="Type de cohorte">
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="type" value={value} checked={form.type === value} onChange={set("type")} />
                <b>{label}</b>
                <small>{value === "fixed" ? "Session avec dates de début et de fin, calendrier précis." : "Groupe sans date de fin : les étudiants rejoignent tant qu’il reste des places."}</small>
              </label>
            ))}
          </div>
        </div>
        <div className="is-wide">
          <div className="co-field" style={{ marginBottom: 6 }}><span>Image de couverture</span></div>
          <ImageCropper value={coverShown} onChange={setCover} />
        </div>
        <label className="co-field is-wide"><span>Nom de la cohorte *</span><input value={form.name} onChange={set("name")} required maxLength={255} placeholder="Ex. Développement Web - Janvier 2027" /></label>
        <label className="co-field is-wide"><span>Description</span><textarea value={form.description || ""} onChange={set("description")} maxLength={5000} /></label>
        <label className="co-field"><span>Formation associée</span>
          <select value={form.course_key || ""} onChange={set("course_key")}>
            <option value="">Aucune</option>
            {courseOptions.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <label className="co-field"><span>Formateur responsable</span>
          <select value={form.teacher_id ?? ""} onChange={set("teacher_id")}>
            <option value="">Non affecté</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <div className="co-field is-wide"><span>Co-formateurs (facultatif)</span>
          <div className="co-checks">
            {teachers.filter((t) => String(t.id) !== String(form.teacher_id)).map((t) => (
              <label className="co-check" key={t.id}>
                <input type="checkbox" checked={form.teacher_ids.includes(t.id)}
                  onChange={(e) => setForm({ ...form, teacher_ids: e.target.checked ? [...form.teacher_ids, t.id] : form.teacher_ids.filter((id) => id !== t.id) })} /> {t.name}
              </label>
            ))}
            {teachers.length < 2 && <small className="co-muted">Crée d’autres comptes formateurs pour les associer.</small>}
          </div>
        </div>
        <label className="co-field"><span>Date de début *</span><input type="date" value={form.start_date} onChange={set("start_date")} required /></label>
        {form.type === "fixed" ? (
          <label className="co-field"><span>Date de fin *</span><input type="date" value={form.end_date || ""} onChange={set("end_date")} required min={form.start_date} /></label>
        ) : (
          <div className="co-field"><span>Date de fin</span><small>Aucune : la cohorte permanente n’a pas de date de fin.</small></div>
        )}
        <label className="co-field"><span>Capacité maximale *</span><input type="number" min="1" max="10000" value={form.capacity} onChange={set("capacity")} required /></label>
        <label className="co-field"><span>Statut</span>
          <select value={form.status} onChange={set("status")}>{Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label className="co-field"><span>Mode d’inscription</span>
          <select value={form.join_mode} onChange={set("join_mode")}>{Object.entries(JOIN_MODE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label className="co-field"><span>Tarif (€)</span><input type="number" min="0" step="0.01" value={form.price} onChange={set("price")} /><small>0 = gratuit. Une cohorte payante est toujours validée par l’administration après paiement.</small></label>
        <label className="co-field is-wide"><span>Programme (visible par tous les étudiants, une ligne par point)</span><textarea value={form.program || ""} onChange={set("program")} maxLength={5000} placeholder={"Module 1 : les bases\nModule 2 : mise en pratique"} /></label>
        <label className="co-field is-wide"><span>Conditions d’inscription</span><textarea value={form.conditions || ""} onChange={set("conditions")} maxLength={3000} placeholder="Prérequis, matériel nécessaire, public visé…" /></label>
        <label className="co-check is-wide"><input type="checkbox" checked={form.registrations_open} onChange={set("registrations_open")} /> Inscriptions ouvertes (les étudiants peuvent rejoindre la cohorte)</label>
        <label className="co-check"><input type="checkbox" checked={form.auto_close_registrations} onChange={set("auto_close_registrations")} /> Fermer automatiquement les inscriptions</label>
        {form.auto_close_registrations && (
          <label className="co-field"><span>Date de fermeture *</span><input type="date" value={form.registration_deadline || ""} onChange={set("registration_deadline")} required /></label>
        )}
        <div className="co-actions is-wide">
          <button className="co-btn" type="button" onClick={onCancel}>Annuler</button>
          <button className="co-btn is-primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer la cohorte"}</button>
        </div>
      </form>
    </article>
  );
}

export default function AdminCohorts({ users, courses, forcePage }) {
  const location = useLocation();
  const navigate = useNavigate();
  const page = forcePage || cohortPageFromPath(location.pathname);
  const selectedId = page === "detail" ? Number(location.pathname.replace(/^\/admin\/cohorts\//, "").split("/")[0]) : null;

  const [cohorts, setCohorts] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null); // null | cohorte à modifier
  const [filters, setFilters] = useState({ q: "", course: "", teacher: "", type: "", status: "" });

  const teachers = useMemo(() => users.filter((u) => u.role === "TEACHER"), [users]);
  const students = useMemo(() => users.filter((u) => u.role === "STUDENT"), [users]);
  const catalog = useMemo(() => courses.map((c) => ({ id: c.id, title: c.title })), [courses]);

  const load = useCallback(async () => {
    setError("");
    try { setCohorts((await listCohortsApi()).cohorts); }
    catch (e) { setError(e.message); setCohorts([]); }
    notifyCohortsChanged();
  }, []);
  useEffect(() => { load(); }, [load, selectedId, page]);

  // Les pages « Liste » exclut les cohortes clôturées ou archivées (elles ont leur propre page).
  const active = useMemo(() => (cohorts || []).filter((c) => !["archivee", "cloturee"].includes(c.display_status) && c.status !== "archivee"), [cohorts]);
  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return active.filter((c) =>
      (!q || `${c.name} ${c.course_title || ""} ${c.teacher_name || ""}`.toLowerCase().includes(q))
      && (!filters.course || c.course_key === filters.course)
      && (!filters.teacher || String(c.teacher_id) === filters.teacher)
      && (!filters.type || c.type === filters.type)
      && (!filters.status || c.display_status === filters.status));
  }, [active, filters]);
  const setFilter = (key) => (e) => setFilters({ ...filters, [key]: e.target.value });

  const saved = (cohort, isEdit, coverError) => {
    setEditing(null);
    if (coverError) setError(`Cohorte enregistrée, mais l’image n’a pas pu être envoyée : ${coverError}`);
    setNotice(isEdit ? "Cohorte mise à jour." : "Cohorte créée.");
    if (!isEdit) navigate("/admin/cohorts/liste");
    load();
  };
  const archive = async (c) => {
    setNotice(""); setError("");
    try { await updateCohortApi(c.id, { status: "archivee", registrations_open: false }); setNotice("Cohorte archivée : retrouve-la dans « Cohortes archivées »."); load(); }
    catch (e) { setError(e.message); }
  };
  const remove = async (c) => {
    if (!window.confirm(`Supprimer définitivement « ${c.name} » ? Ses inscriptions, séances et annonces seront perdues.`)) return;
    setNotice(""); setError("");
    try { await deleteCohortApi(c.id); setNotice("Cohorte supprimée."); load(); }
    catch (e) { setError(e.message); }
  };

  if (editing) {
    return (
      <div className="co-root">
        <CohortForm initial={editing} courses={catalog} teachers={teachers} onSaved={saved} onCancel={() => setEditing(null)} />
      </div>
    );
  }
  if (page === "detail") {
    return <CohortDetail id={selectedId} role="admin" candidates={students} onBack={() => navigate("/admin/cohorts/liste")} onEdit={(c) => setEditing(c)} />;
  }
  if (page === "creer") {
    return (
      <div className="co-root">
        <CohortForm initial={null} courses={catalog} teachers={teachers} onSaved={saved} onCancel={() => navigate("/admin/cohorts/liste")} />
      </div>
    );
  }
  if (page === "demandes") return <CohortRequests />;
  if (page === "etudiants") return <CohortStudents cohorts={cohorts} users={users} />;
  if (page === "calendrier") return <CohortCalendar cohorts={cohorts} users={users} />;
  if (page === "archivees") return <CohortArchive cohorts={cohorts} onChanged={load} />;
  if (page === "statistiques") return <CohortStatsPage renderStats={(stats) => <Stats stats={stats} />} />;

  const courseFilterOptions = catalog.filter((c) => active.some((x) => x.course_key === c.id));
  return (
    <div className="co-root">
      <div className="co-head" style={{ marginBottom: 0 }}>
        <div><p className="co-sub">Groupes à durée déterminée ou permanents, avec leurs étudiants, leur formateur et leur calendrier.</p></div>
        <Link className="co-btn is-primary" to="/admin/cohorts/creer"><Plus size={15} aria-hidden="true" /> Nouvelle cohorte</Link>
      </div>
      {notice && <p className="co-alert is-success" role="status">{notice}</p>}
      {error && <p className="co-alert is-error" role="alert">{error}</p>}

      <article className="co-card">
        <div className="co-filters">
          <label className="co-field co-search"><span>Recherche</span><Search size={15} aria-hidden="true" /><input value={filters.q} onChange={setFilter("q")} placeholder="Nom, formation, formateur…" /></label>
          <label className="co-field"><span>Formation</span><select value={filters.course} onChange={setFilter("course")}><option value="">Toutes</option>{courseFilterOptions.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
          <label className="co-field"><span>Formateur</span><select value={filters.teacher} onChange={setFilter("teacher")}><option value="">Tous</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label className="co-field"><span>Type</span><select value={filters.type} onChange={setFilter("type")}><option value="">Tous</option>{Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="co-field"><span>Statut</span><select value={filters.status} onChange={setFilter("status")}><option value="">Tous</option>{Object.entries(DISPLAY_LABELS).filter(([v]) => !["archivee", "cloturee"].includes(v)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
      </article>

      {cohorts === null ? <p className="co-empty" role="status">Chargement des cohortes…</p>
        : visible.length ? (
          <div className="co-grid">
            {visible.map((c) => (
              <CohortCard key={c.id} cohort={c} actions={
                <>
                  <Link className="co-btn is-primary is-small" to={`/admin/cohorts/${c.id}`}>Détails</Link>
                  <button className="co-btn is-small" type="button" onClick={() => { setNotice(""); setEditing(c); }}>Modifier</button>
                  <button className="co-btn is-small" type="button" onClick={() => archive(c)}><Archive size={13} aria-hidden="true" /> Archiver</button>
                  <button className="co-btn is-small is-danger" type="button" onClick={() => remove(c)} aria-label={`Supprimer ${c.name}`}><Trash2 size={13} aria-hidden="true" /></button>
                </>
              } />
            ))}
          </div>
        ) : (
          <p className="co-empty"><b>{active.length ? "Aucune cohorte ne correspond aux filtres" : "Aucune cohorte pour le moment"}</b>{active.length ? "Modifie ou réinitialise les filtres." : "Crée la première cohorte avec le bouton « Nouvelle cohorte »."}</p>
        )}
    </div>
  );
}
