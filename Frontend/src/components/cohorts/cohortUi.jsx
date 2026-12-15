import { CalendarDays, Clock, GraduationCap, Infinity as InfinityIcon, UserRound, Users } from "lucide-react";
import { coverSrc } from "../../utils/apiCohorts.js";
import "./cohorts.css";

export const TYPE_LABELS = { fixed: "Durée déterminée", permanent: "Permanente" };
// Statuts d'une cohorte (valeurs enregistrées) et statuts affichés (display_status : « complète » et « clôturée » en plus).
export const STATUS_LABELS = { brouillon: "Brouillon", ouverte: "Ouverte", en_cours: "En cours", terminee: "Terminée", archivee: "Archivée" };
export const DISPLAY_LABELS = { brouillon: "Brouillon", ouverte: "Ouverte", complete: "Complète", en_cours: "En cours", cloturee: "Clôturée", archivee: "Archivée" };
export const ENROLL_LABELS = { en_attente: "En attente", confirmee: "Confirmée", refusee: "Refusée", annulee: "Annulée" };
export const JOIN_MODE_LABELS = { direct: "Inscription directe", validation: "Sur validation de l’administration" };
export const SESSION_TYPES = {
  live: "Cours en direct",
  formation: "Séance de formation",
  tp: "Travaux pratiques",
  examen: "Examen",
  devoir: "Date limite de devoir",
};
export const RESOURCE_TYPES = { cours: "Cours", ressource: "Ressource", devoir: "Devoir", quiz: "Quiz" };

export function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}
export function fmtLongDate(value) {
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
export function fmtDateTime(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
export const fmtPrice = (price) => (!price ? "Gratuit" : `${Number(price).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`);
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function TypeBadge({ type }) {
  return (
    <span className={`co-badge is-${type}`}>
      {type === "permanent" ? <InfinityIcon size={12} aria-hidden="true" /> : <CalendarDays size={12} aria-hidden="true" />}
      {TYPE_LABELS[type] || type}
    </span>
  );
}
/** Badge de statut : accepte un statut enregistré ou affiché. */
export const StatusBadge = ({ status }) => <span className={`co-badge is-${status}`}>{DISPLAY_LABELS[status] || STATUS_LABELS[status] || status}</span>;
export const EnrollBadge = ({ status }) => <span className={`co-badge is-enroll-${status}`}>{ENROLL_LABELS[status] || status}</span>;

/** Texte clair sur l'état des inscriptions. */
export function registrationLabel(cohort) {
  if (cohort.registrations_effective) return { text: "Inscriptions ouvertes", ok: true };
  if (["terminee", "archivee"].includes(cohort.status)) return { text: "Inscriptions closes", ok: false };
  if (cohort.places_left === 0) return { text: "Complet", ok: false };
  return { text: "Inscriptions fermées", ok: false };
}

export const periodLabel = (cohort) =>
  cohort.type === "permanent" ? `Depuis le ${fmtDate(cohort.start_date)} · sans date de fin` : `${fmtDate(cohort.start_date)} → ${fmtDate(cohort.end_date)}`;

/** Noms de tous les formateurs (responsable en premier). */
export const teachersLabel = (cohort) => {
  const names = [cohort.teacher_name, ...(cohort.co_teachers || []).map((t) => t.name)].filter(Boolean);
  return names.length ? names.join(", ") : "Non affecté";
};

export function Person({ name, email, avatar }) {
  const initials = String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return (
    <div className="co-person">
      <span className="co-avatar">{avatar ? <img src={avatar} alt="" /> : initials}</span>
      <div><strong>{name}</strong>{email && <small>{email}</small>}</div>
    </div>
  );
}

export function Bar({ value }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return <div className="co-bar" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${v}%` }} /></div>;
}

/** Image de couverture de la cohorte, ou image par défaut professionnelle si aucune n'a été ajoutée. */
export function CohortCover({ cohort, className = "" }) {
  const src = coverSrc(cohort.cover_url);
  return (
    <div className={`co-cover ${className}`}>
      {src ? <img src={src} alt={`Couverture de la cohorte ${cohort.name}`} loading="lazy" /> : (
        <div className="co-cover-default" role="img" aria-label="Image par défaut de la cohorte">
          <svg viewBox="0 0 320 180" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="coCoverG" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#0a1a14" /><stop offset=".55" stopColor="#0b6b3f" /><stop offset="1" stopColor="#00f08b" />
              </linearGradient>
            </defs>
            <rect width="320" height="180" fill="url(#coCoverG)" />
            <g fill="none" stroke="#ffffff" strokeOpacity=".14" strokeWidth="1.2">
              <circle cx="262" cy="34" r="74" /><circle cx="262" cy="34" r="108" /><circle cx="262" cy="34" r="142" />
            </g>
            <g fill="#ffffff" fillOpacity=".92" transform="translate(110 54)">
              <path d="M50 0 100 22 50 44 0 22Z" />
              <path d="M18 38v26c0 8 14 16 32 16s32-8 32-16V38L50 52Z" fillOpacity=".78" />
              <rect x="94" y="26" width="4" height="38" rx="2" />
            </g>
          </svg>
          <span>{TYPE_LABELS[cohort.type]}</span>
        </div>
      )}
    </div>
  );
}

/** Carte de cohorte : couverture, nom, formation, formateur, dates, statut, places. `actions` : boutons du bas. */
export function CohortCard({ cohort, actions, children }) {
  const reg = registrationLabel(cohort);
  return (
    <article className="co-cohort">
      <CohortCover cohort={cohort} />
      <div className="co-cohort-body">
        <div className="co-cohort-top">
          <TypeBadge type={cohort.type} />
          <StatusBadge status={cohort.display_status || cohort.status} />
          {cohort.enrollment_status && <EnrollBadge status={cohort.enrollment_status} />}
        </div>
        <h3>{cohort.name}</h3>
        {cohort.description && <p className="co-muted" style={{ fontSize: 13, lineHeight: 1.5 }}>{cohort.description.length > 100 ? `${cohort.description.slice(0, 100)}…` : cohort.description}</p>}
        <dl>
          <div><dt><GraduationCap size={13} aria-hidden="true" /> Formation</dt><dd>{cohort.course_title || "—"}</dd></div>
          <div><dt><UserRound size={13} aria-hidden="true" /> Formateur</dt><dd>{teachersLabel(cohort)}</dd></div>
          <div><dt><Clock size={13} aria-hidden="true" /> Période</dt><dd>{periodLabel(cohort)}</dd></div>
          <div><dt><Users size={13} aria-hidden="true" /> Places</dt><dd>{cohort.places_left} libre{cohort.places_left > 1 ? "s" : ""} · {cohort.student_count}/{cohort.capacity}</dd></div>
        </dl>
        <Bar value={(cohort.student_count / cohort.capacity) * 100} />
        <span className={`co-badge ${reg.ok ? "is-ok" : "is-closed"}`} style={{ justifySelf: "start" }}>{reg.text}</span>
        {children}
        {actions && <div className="co-cohort-actions">{actions}</div>}
      </div>
    </article>
  );
}
