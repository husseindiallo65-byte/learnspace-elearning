import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Compass, Users } from "lucide-react";
import { cancelJoinApi, listCohortsApi } from "../../utils/apiCohorts.js";
import { Bar, CohortCard, fmtDate } from "./cohortUi.jsx";
import CohortDetail from "./CohortDetail.jsx";
import "./cohorts.css";

/** Prochaines séances et progression affichées sur la carte d'un étudiant. */
function StudentExtras({ cohort }) {
  return (
    <>
      <div className="co-progress">
        <span className="co-muted" style={{ fontSize: 12 }}>Ma progression</span>
        {cohort.my_progress === null || cohort.my_progress === undefined
          ? <span className="co-muted" style={{ fontSize: 13 }}>Pas encore renseignée</span>
          : <><b>{cohort.my_progress} %</b><Bar value={cohort.my_progress} /></>}
      </div>
      <div className="co-next">
        <b>Prochaines séances</b>
        {cohort.next_sessions?.length
          ? cohort.next_sessions.map((s) => <span key={s.id}>{fmtDate(s.session_date)}{s.start_time ? ` · ${s.start_time}` : ""} — {s.title}</span>)
          : <span className="co-muted">Aucune séance programmée.</span>}
      </div>
    </>
  );
}

/**
 * « Mes cohortes » : formateur (cohortes qui lui sont attribuées) ou étudiant (ses inscriptions).
 * basePath : chemin de la section, ex. "/dashboard/teacher/cohortes". discoverPath : page « Cohortes disponibles » (étudiant).
 */
export default function CohortsSection({ role, basePath, discoverPath }) {
  const location = useLocation();
  const navigate = useNavigate();
  const rest = location.pathname.slice(basePath.length).replace(/^\/|\/$/g, "");
  const selectedId = /^\d+$/.test(rest) ? Number(rest) : null;

  const [cohorts, setCohorts] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try { setCohorts((await listCohortsApi()).cohorts); } catch (e) { setError(e.message); setCohorts([]); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (selectedId) return <CohortDetail id={selectedId} role={role} onBack={() => navigate(basePath)} />;

  const isStudent = role === "student";
  const confirmed = isStudent ? (cohorts || []).filter((c) => c.enrollment_status === "confirmee") : cohorts || [];
  const pending = isStudent ? (cohorts || []).filter((c) => c.enrollment_status === "en_attente") : [];
  const history = isStudent ? (cohorts || []).filter((c) => ["refusee", "annulee"].includes(c.enrollment_status)) : [];

  const cancel = async (cohort) => {
    if (!window.confirm(`Annuler ta demande pour « ${cohort.name} » ?`)) return;
    setError(""); setNotice("");
    try { await cancelJoinApi(cohort.id); setNotice("Demande annulée."); await load(); } catch (e) { setError(e.message); }
  };

  const discoverLink = discoverPath && <Link className="co-btn" to={discoverPath}><Compass size={15} aria-hidden="true" /> Découvrir les cohortes disponibles</Link>;

  return (
    <div className="co-root">
      {notice && <p className="co-alert is-success" role="status">{notice}</p>}
      {error && <p className="co-alert is-error" role="alert">{error}</p>}
      {cohorts === null ? <p className="co-empty" role="status">Chargement…</p> : (
        <>
          <article className="co-card">
            <div className="co-head">
              <div><h3>{isStudent ? "Mes cohortes" : "Cohortes qui me sont attribuées"}</h3><p className="co-sub">{confirmed.length} cohorte(s){isStudent ? " dont l’inscription est confirmée" : ""}</p></div>
              {isStudent && discoverLink}
            </div>
            {confirmed.length ? (
              <div className="co-grid">
                {confirmed.map((c) => (
                  <CohortCard key={c.id} cohort={c}
                    actions={<Link className="co-btn is-primary" to={`${basePath}/${c.id}`}>{isStudent ? "Accéder à ma cohorte" : "Gérer la cohorte"}</Link>}>
                    {isStudent && <StudentExtras cohort={c} />}
                  </CohortCard>
                ))}
              </div>
            ) : (
              <p className="co-empty"><Users size={22} aria-hidden="true" /><b>{isStudent ? "Tu n’as pas encore de cohorte" : "Aucune cohorte ne t’est attribuée"}</b>
                {isStudent ? "Découvre les cohortes disponibles et rejoins celle qui t’intéresse." : "L’administrateur peut t’affecter à une cohorte depuis « Gestion des cohortes »."}</p>
            )}
          </article>

          {pending.length > 0 && (
            <article className="co-card">
              <div className="co-head"><div><h3>Demandes en attente</h3><p className="co-sub">Tu auras accès au contenu privé dès que l’administration aura validé ta demande.</p></div></div>
              <div className="co-grid">
                {pending.map((c) => (
                  <CohortCard key={c.id} cohort={c} actions={<>
                    <Link className="co-btn is-small" to={`${discoverPath}/${c.id}`}>Voir la cohorte</Link>
                    <button type="button" className="co-btn is-small is-danger" onClick={() => cancel(c)}>Annuler ma demande</button>
                  </>} />
                ))}
              </div>
            </article>
          )}

          {history.length > 0 && (
            <article className="co-card">
              <div className="co-head"><div><h3>Historique</h3><p className="co-sub">Demandes refusées ou annulées.</p></div></div>
              <div className="co-grid">
                {history.map((c) => <CohortCard key={c.id} cohort={c} actions={<Link className="co-btn is-small" to={`${discoverPath}/${c.id}`}>Voir la cohorte</Link>} />)}
              </div>
            </article>
          )}
        </>
      )}
    </div>
  );
}
