import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { UsersRound } from "lucide-react";
import { listCohortsApi } from "../../utils/apiCohorts.js";
import { TypeBadge } from "./cohortUi.jsx";
import "./cohorts.css";

/** Bandeau de la vue d'ensemble étudiant : accès rapide à sa cohorte (rien si l'étudiant n'en a aucune). */
export default function CohortBanner({ basePath = "/dashboard/student/cohortes" }) {
  const [cohorts, setCohorts] = useState([]);
  useEffect(() => {
    let active = true;
    listCohortsApi().then((d) => active && setCohorts(d.cohorts.filter((c) => c.enrollment_status === "confirmee" && c.status !== "archivee"))).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!cohorts.length) return null;
  const first = cohorts[0];
  const to = cohorts.length === 1 ? `${basePath}/${first.id}` : basePath;
  return (
    <div className="co-root">
      <article className="co-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <span className="co-avatar" style={{ width: 42, height: 42 }}><UsersRound size={20} aria-hidden="true" /></span>
          <div style={{ minWidth: 0 }}>
            <b style={{ display: "block" }}>{cohorts.length === 1 ? first.name : `${cohorts.length} cohortes`}</b>
            <span className="co-muted" style={{ fontSize: 13 }}>{cohorts.length === 1 ? <>Avec {first.teacher_name || "ton formateur"} · <TypeBadge type={first.type} /></> : "Retrouve tes groupes, séances et annonces."}</span>
          </div>
        </div>
        <Link className="co-btn is-primary" to={to}>Accéder à ma cohorte</Link>
      </article>
    </div>
  );
}
