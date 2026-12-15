import { Archive, CalendarDays, ChartColumn, CirclePlus, LayoutList, UserCheck, Users } from "lucide-react";

// Sous-pages du menu déroulant « Gestion des cohortes » (route : /admin/cohorts/<id>).
export const COHORT_PAGES = [
  { id: "liste", label: "Liste des cohortes", icon: LayoutList },
  { id: "creer", label: "Créer une cohorte", icon: CirclePlus },
  { id: "demandes", label: "Demandes d’inscription", icon: UserCheck },
  { id: "etudiants", label: "Étudiants inscrits", icon: Users },
  { id: "calendrier", label: "Calendrier des cohortes", icon: CalendarDays },
  { id: "archivees", label: "Cohortes archivées", icon: Archive },
  { id: "statistiques", label: "Statistiques des cohortes", icon: ChartColumn },
];

/** Sous-page active d'après l'URL (liste par défaut ; `detail` pour /admin/cohorts/<numéro>). */
export function cohortPageFromPath(pathname) {
  const rest = pathname.replace(/^\/admin\/cohorts\/?/, "").split("/")[0];
  if (/^\d+$/.test(rest)) return "detail";
  return COHORT_PAGES.some((p) => p.id === rest) ? rest : "liste";
}

export const COHORTS_CHANGED = "zion:cohorts-changed";
export const notifyCohortsChanged = () => window.dispatchEvent(new Event(COHORTS_CHANGED));
