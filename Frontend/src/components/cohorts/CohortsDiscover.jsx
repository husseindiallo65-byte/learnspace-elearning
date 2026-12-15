import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, Search } from "lucide-react";
import {
  cancelJoinApi,
  getPublicCohortApi,
  joinCohortApi,
  listAvailableCohortsApi,
} from "../../utils/apiCohorts.js";
import {
  Bar, CohortCard, CohortCover, DISPLAY_LABELS, EnrollBadge, JOIN_MODE_LABELS, StatusBadge, TYPE_LABELS, TypeBadge,
  fmtPrice, periodLabel, registrationLabel, teachersLabel,
} from "./cohortUi.jsx";
import "./cohorts.css";

/** Page « Voir la cohorte » : informations publiques uniquement (aucune donnée privée) et bouton « Rejoindre la cohorte ». */
function PublicCohort({ id, basePath, myPath }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getPublicCohortApi(id).then(setData).catch((e) => setError(e.message)), [id]);
  useEffect(() => { setData(null); setError(""); setNotice(""); load(); }, [load]);

  if (error && !data) return <div className="co-root"><p className="co-alert is-error" role="alert">{error}</p><button className="co-btn" onClick={() => navigate(basePath)}><ArrowLeft size={15} /> Retour</button></div>;
  if (!data) return <div className="co-root"><p className="co-empty" role="status">Chargement de la cohorte…</p></div>;

  const { cohort, enrollment_status: enrollment, can_join: canJoin, join_blocked_reason: blocked, has_private_access: hasAccess } = data;
  const reg = registrationLabel(cohort);

  const run = async (fn) => {
    setBusy(true); setError(""); setNotice("");
    try { const r = await fn(); if (r?.message) setNotice(r.message); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="co-root">
      <button className="co-btn is-small" type="button" onClick={() => navigate(basePath)} style={{ justifySelf: "start" }}><ArrowLeft size={14} aria-hidden="true" /> Toutes les cohortes</button>
      <CohortCover cohort={cohort} className="is-hero" />
      <div className="co-cohort-top"><TypeBadge type={cohort.type} /><StatusBadge status={cohort.display_status} />{enrollment && <EnrollBadge status={enrollment} />}</div>
      <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-.02em" }}>{cohort.name}</h2>
      {notice && <p className="co-alert is-success" role="status">{notice}</p>}
      {error && <p className="co-alert is-error" role="alert">{error}</p>}

      <div className="co-two">
        <div className="co-root" style={{ gap: 16 }}>
          {cohort.description && <article className="co-card"><h3 style={{ marginBottom: 8 }}>Présentation</h3><p className="co-muted" style={{ lineHeight: 1.6, whiteSpace: "pre-line" }}>{cohort.description}</p></article>}
          {cohort.program && (
            <article className="co-card"><h3 style={{ marginBottom: 10 }}>Programme</h3>
              <ul className="co-program">{cohort.program.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>
            </article>
          )}
          <article className="co-card">
            <h3 style={{ marginBottom: 12 }}>Informations pratiques</h3>
            <div className="co-facts">
              <div className="co-fact"><span>Formation associée</span><b>{cohort.course_title || "—"}</b></div>
              <div className="co-fact"><span>Formateur responsable</span><b>{teachersLabel(cohort)}</b></div>
              <div className="co-fact"><span>Type</span><b>{cohort.type === "permanent" ? "Permanente (sans date de fin)" : "Durée déterminée"}</b></div>
              <div className="co-fact"><span>Dates</span><b>{periodLabel(cohort)}</b></div>
              <div className="co-fact"><span>Séances programmées</span><b>{data.sessions_count}</b></div>
            </div>
          </article>
          {cohort.conditions && <article className="co-card"><h3 style={{ marginBottom: 8 }}>Conditions d’inscription</h3><p className="co-muted" style={{ lineHeight: 1.6, whiteSpace: "pre-line" }}>{cohort.conditions}</p></article>}
        </div>

        <aside className="co-side">
          <article className="co-card" style={{ display: "grid", gap: 12 }}>
            <div className="co-price">{fmtPrice(cohort.price)}</div>
            <p className="co-muted" style={{ fontSize: 13 }}>
              {cohort.price > 0 ? "Inscription validée par l’administration après paiement." : JOIN_MODE_LABELS[cohort.join_mode]}
            </p>
            <div style={{ display: "grid", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}><span>Places</span><span>{cohort.places_left} libre{cohort.places_left > 1 ? "s" : ""} / {cohort.capacity}</span></div>
              <Bar value={(cohort.student_count / cohort.capacity) * 100} />
            </div>
            <span className={`co-badge ${reg.ok ? "is-ok" : "is-closed"}`} style={{ justifySelf: "start" }}>{reg.text}</span>

            {hasAccess ? (
              <Link className="co-btn is-primary" to={`${myPath}/${cohort.id}`}>Accéder à ma cohorte</Link>
            ) : enrollment === "en_attente" ? (
              <>
                <p className="co-alert is-success" style={{ background: "var(--co-warn-soft)", color: "var(--co-warn)" }}>Ta demande est en attente de validation.</p>
                <button type="button" className="co-btn is-danger" disabled={busy} onClick={() => run(async () => { await cancelJoinApi(cohort.id); return { message: "Demande annulée." }; })}>Annuler ma demande</button>
              </>
            ) : (
              <>
                <button type="button" className="co-btn is-primary" disabled={!canJoin || busy} onClick={() => run(() => joinCohortApi(cohort.id))}>
                  {busy ? "Envoi…" : "Rejoindre la cohorte"}
                </button>
                {!canJoin && blocked && <p className="co-sub">{blocked}</p>}
              </>
            )}
            {cohort.course_key && (
              <Link className="co-btn is-small" to={`/formations/${cohort.course_key}`}><BookOpen size={13} aria-hidden="true" /> Voir la formation</Link>
            )}
          </article>
        </aside>
      </div>
    </div>
  );
}

/** « Cohortes disponibles » : toutes les cohortes publiées, avec filtres, puis page de détails. */
export default function CohortsDiscover({ basePath, myPath }) {
  const location = useLocation();
  const rest = location.pathname.slice(basePath.length).replace(/^\/|\/$/g, "");
  const selectedId = /^\d+$/.test(rest) ? Number(rest) : null;

  const [cohorts, setCohorts] = useState(null);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ q: "", course: "", teacher: "", type: "", status: "" });

  useEffect(() => {
    if (selectedId) return;
    listAvailableCohortsApi().then((d) => setCohorts(d.cohorts)).catch((e) => { setError(e.message); setCohorts([]); });
  }, [selectedId]);

  const courses = useMemo(() => [...new Set((cohorts || []).map((c) => c.course_title).filter(Boolean))].sort(), [cohorts]);
  const teachers = useMemo(() => [...new Set((cohorts || []).flatMap((c) => [c.teacher_name, ...(c.co_teachers || []).map((t) => t.name)]).filter(Boolean))].sort(), [cohorts]);
  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return (cohorts || []).filter((c) =>
      (!q || `${c.name} ${c.description || ""} ${c.course_title || ""}`.toLowerCase().includes(q))
      && (!filters.course || c.course_title === filters.course)
      && (!filters.teacher || teachersLabel(c).split(", ").includes(filters.teacher))
      && (!filters.type || c.type === filters.type)
      && (!filters.status || c.display_status === filters.status));
  }, [cohorts, filters]);
  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  if (selectedId) return <PublicCohort id={selectedId} basePath={basePath} myPath={myPath} />;

  return (
    <div className="co-root">
      {error && <p className="co-alert is-error" role="alert">{error}</p>}
      <article className="co-card">
        <div className="co-filters">
          <label className="co-field co-search"><span>Recherche</span><Search size={15} aria-hidden="true" /><input value={filters.q} onChange={setF("q")} placeholder="Nom, formation…" /></label>
          <label className="co-field"><span>Formation</span><select value={filters.course} onChange={setF("course")}><option value="">Toutes</option>{courses.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label className="co-field"><span>Formateur</span><select value={filters.teacher} onChange={setF("teacher")}><option value="">Tous</option>{teachers.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label className="co-field"><span>Type</span><select value={filters.type} onChange={setF("type")}><option value="">Tous</option>{Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="co-field"><span>Statut</span><select value={filters.status} onChange={setF("status")}><option value="">Tous</option>{Object.entries(DISPLAY_LABELS).filter(([v]) => v !== "brouillon").map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
      </article>
      {cohorts === null ? <p className="co-empty" role="status">Chargement des cohortes…</p>
        : visible.length ? (
          <div className="co-grid">
            {visible.map((c) => <CohortCard key={c.id} cohort={c} actions={<Link className="co-btn is-primary" to={`${basePath}/${c.id}`}>Voir la cohorte</Link>} />)}
          </div>
        ) : <p className="co-empty"><b>{cohorts.length ? "Aucune cohorte ne correspond aux filtres" : "Aucune cohorte disponible pour le moment"}</b>{cohorts.length ? "Modifie les filtres pour voir plus de résultats." : "Les nouvelles cohortes apparaîtront ici dès leur publication."}</p>}
    </div>
  );
}
