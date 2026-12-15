import {
  ChartNoAxesCombined,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Presentation,
  Settings,
  Users,
  UsersRound,
  Wallet,
} from "lucide-react";
import { COHORT_PAGES } from "./cohortPages.js";

/**
 * Configuration unique de la Sidebar administrateur : chaque rubrique (menu déroulant)
 * contient ses sous-pages. Route d'une sous-page : /admin/<rubrique>/<page>.
 * Une rubrique à page unique (Vue d'ensemble) est un simple lien.
 */
export const ADMIN_NAV = [
  { id: "overview", label: "Vue d’ensemble", icon: LayoutDashboard, pages: [{ id: "", label: "Tableau de bord principal" }] },
  { id: "cohorts", label: "Gestion des cohortes", icon: UsersRound, pages: [...COHORT_PAGES.map(({ id, label }) => ({ id, label })), { id: "seances-video", label: "Gestion des séances vidéo" }] },
  {
    id: "formations", label: "Gestion des formations", icon: GraduationCap, pages: [
      { id: "liste", label: "Liste des formations" },
      { id: "creer", label: "Créer une formation" },
      { id: "categories", label: "Catégories" },
      { id: "cours", label: "Gestion des cours" },
      { id: "lecons", label: "Gestion des leçons" },
      { id: "inscriptions", label: "Inscriptions aux formations" },
    ],
  },
  {
    id: "students", label: "Gestion des étudiants", icon: Users, pages: [
      { id: "liste", label: "Liste des étudiants" },
      { id: "nouveaux", label: "Nouveaux étudiants" },
      { id: "profils", label: "Profils des étudiants" },
      { id: "progression", label: "Progression des étudiants" },
      { id: "resultats", label: "Résultats et performances" },
    ],
  },
  {
    id: "teachers", label: "Gestion des formateurs", icon: Presentation, pages: [
      { id: "liste", label: "Liste des formateurs" },
      { id: "ajouter", label: "Ajouter un formateur" },
      { id: "formations", label: "Affectation aux formations" },
      { id: "cohortes", label: "Affectation aux cohortes" },
      { id: "suivi", label: "Suivi des formateurs" },
    ],
  },
  {
    id: "evaluations", label: "Gestion des évaluations", icon: ClipboardCheck, pages: [
      { id: "quiz", label: "Gestion des quiz" },
      { id: "devoirs", label: "Gestion des devoirs" },
      { id: "examens", label: "Examens" },
      { id: "resultats", label: "Résultats" },
      { id: "corrections", label: "Corrections et évaluations" },
      { id: "certificats", label: "Certificats" },
    ],
  },
  {
    id: "finance", label: "Gestion financière", icon: Wallet, pages: [
      { id: "paiements", label: "Paiements" },
      { id: "transactions", label: "Transactions" },
      { id: "factures", label: "Factures" },
      { id: "historique", label: "Historique des paiements" },
      { id: "rapports", label: "Rapports financiers" },
    ],
  },
  {
    id: "communication", label: "Communication", icon: Megaphone, pages: [
      { id: "annonces", label: "Annonces" },
      { id: "messages", label: "Messages" },
      { id: "notifications", label: "Notifications" },
      { id: "etudiants", label: "Communications avec les étudiants" },
      { id: "formateurs", label: "Communications avec les formateurs" },
    ],
  },
  {
    id: "reports", label: "Rapports et statistiques", icon: ChartNoAxesCombined, pages: [
      { id: "generales", label: "Statistiques générales" },
      { id: "formations", label: "Rapports des formations" },
      { id: "cohortes", label: "Rapports des cohortes" },
      { id: "etudiants", label: "Rapports des étudiants" },
      { id: "formateurs", label: "Rapports des formateurs" },
      { id: "export", label: "Exportation des données" },
    ],
  },
  {
    id: "settings", label: "Paramètres", icon: Settings, pages: [
      { id: "profil", label: "Profil administrateur" },
      { id: "generaux", label: "Paramètres généraux" },
      { id: "roles", label: "Gestion des rôles" },
      { id: "permissions", label: "Gestion des permissions" },
      { id: "configuration", label: "Configuration de la plateforme" },
      { id: "journaux", label: "Journaux de sécurité" },
      { id: "video", label: "Paramètres des plateformes vidéo" },
    ],
  },
];

// Anciennes adresses (liens existants, favoris) : redirigées vers la sous-page équivalente.
const LEGACY = {
  users: "teachers/liste", courses: "formations/cours", modules: "formations/cours", categories: "formations/categories",
  quizzes: "evaluations/quiz", certificates: "evaluations/certificats", enrollments: "formations/inscriptions",
  notifications: "communication/notifications", security: "settings/configuration",
};

export const adminPath = (group, page) => (group === "overview" ? "/admin" : `/admin/${group}/${page}`);

/**
 * Analyse l'URL : { kind: "page", group, page } | { kind: "redirect", to } | { kind: "notfound" }.
 * Les routes inexistantes aboutissent à « notfound » (page d'erreur dans le Dashboard).
 */
export function resolveAdminRoute(pathname) {
  const parts = pathname.replace(/^\/admin\/?/, "").split("/").filter(Boolean);
  const [g, p, ...extra] = parts;
  if (!g) return { kind: "page", group: "overview", page: "" };
  if (LEGACY[g] && !p) return { kind: "redirect", to: `/admin/${LEGACY[g]}` };
  const group = ADMIN_NAV.find((item) => item.id === g);
  if (!group || g === "overview") return { kind: "notfound" };
  if (!p) return { kind: "redirect", to: adminPath(g, group.pages[0].id) };
  // Cohortes : /admin/cohorts/<numéro> ouvre le détail d'une cohorte.
  if (g === "cohorts" && /^\d+$/.test(p) && !extra.length) return { kind: "page", group: g, page: "detail" };
  if (extra.length || !group.pages.some((page) => page.id === p)) return { kind: "notfound" };
  return { kind: "page", group: g, page: p };
}

export const findGroup = (id) => ADMIN_NAV.find((item) => item.id === id);
