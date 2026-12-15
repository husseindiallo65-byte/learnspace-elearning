import { useEffect, useState } from "react";

export const SESSION_STATUS = { scheduled: "Programmée", live: "En cours", ended: "Terminée", cancelled: "Annulée" };
export const RECORDING_STATUS = { available: "Replay disponible", processing: "En cours de traitement", none: "Aucun enregistrement", pending: "En attente de la séance", error: "Erreur de synchronisation" };
export const PLATFORM_OPTIONS = [["bigbluebutton", "BigBlueButton"], ["google_meet", "Google Meet"]];

export const REPLAY_PLATFORM_OPTIONS = [...PLATFORM_OPTIONS, ["upload", "Import manuel"]];
export const startOf = (s) => new Date(`${s.session_date}T${s.start_time || "00:00"}:00`);
export const fmtTime = (s) => (s.start_time ? `${s.start_time}${s.end_time ? ` – ${s.end_time}` : ""}` : "Journée");
export const fmtDuration = (minutes) => (!minutes ? "—" : minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}` : `${minutes} min`);
export const fmtSeconds = (sec) => (!sec ? "—" : fmtDuration(Math.max(1, Math.round(sec / 60))));
export const longDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Compte à rebours jusqu'au début de la séance (se met à jour chaque seconde, seulement si elle est à moins de 7 jours). */
export function Countdown({ session }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const diff = startOf(session).getTime() - now;
  if (!session.start_time || diff <= 0 || diff > 7 * 86400000) return null;
  const d = Math.floor(diff / 86400000); const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000); const s = Math.floor((diff % 60000) / 1000);
  const text = d ? `${d} j ${h} h ${m} min` : h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min ${String(s).padStart(2, "0")} s`;
  return <span className="lv-countdown" aria-live="off">Début dans {text}</span>;
}

export const Feedback = ({ error, notice }) => (
  <>
    {error && <p className="co-alert is-error" role="alert">{error}</p>}
    {notice && <p className="co-alert is-success" role="status">{notice}</p>}
  </>
);
