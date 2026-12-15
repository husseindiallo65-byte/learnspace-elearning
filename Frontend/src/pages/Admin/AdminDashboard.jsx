import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown as CohortChevron, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Brain,
  ChartNoAxesCombined,
  Check,
  ClipboardList,
  ChevronRight,
  CirclePlay,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  House,
  LayoutDashboard,
  Layers3,
  LogOut,
  Menu,
  Palette,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Settings,
  Presentation,
  Trash2,
  Upload,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import { getCatalogCourses, saveCatalogCourses } from "../../data/courses.js";
import { logoutDemoAccount } from "../../utils/demoAuth.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { getAdminStatsApi, listEnrollmentsApi, listUsersApi } from "../../utils/apiAdmin.js";
import { BorderBeam } from "../../components/ui/border-beam-search.jsx";
import { ThemeToggle } from "../../components/ui/theme-toggle.jsx";
import AdminTools from "./AdminTools.jsx";
import VideoSettings from "./VideoSettings.jsx";
import AdminOverview from "./AdminOverview.jsx";
import AdminStudents from "./AdminStudents.jsx";
import AdminCohorts from "./AdminCohorts.jsx";
import { COHORTS_CHANGED } from "./cohortPages.js";
import { ADMIN_NAV, adminPath, findGroup, resolveAdminRoute } from "./adminNav.js";
import {
  Announcements, AdminProfile, Assignments, ExportData, Exams, NotFoundAdmin, NotImplemented, Payments, Permissions, QuizResults,
  ReportFormations, ReportStudents, Roles, SecurityLogs, StudentProfiles, StudentProgress, StudentsNew, TeacherCohortAssign, TeacherCourseAssign, TeacherFollowUp,
} from "./AdminPages.jsx";
import TeachersManager from "./TeachersManager.jsx";
import AdminVideoSessions from "./AdminVideoSessions.jsx";
import { getCohortStatsApi } from "../../utils/apiCohorts.js";
import "./AdminDashboard.css";
import "./AdminShell.css";
import "./AdminDark.css";

const emptyForm = {
  title: "",
  category: "",
  instructor: "",
  duration: "",
  level: "Débutant",
  shortDescription: "",
  description: "",
  image: "",
};

// Les formations livrées avec le site n'ont pas de date de création : on mémorise leur première apparition dans ce navigateur (affichage seulement, hors graphique).
function stampFirstSeen(courses) {
  const key = "learnspace_course_first_seen";
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(key) || "{}"); } catch { seen = {}; }
  let changed = false;
  const stamped = courses.map((course) => {
    if (course.createdAt || course.firstSeenAt) return course;
    if (!seen[course.id]) { seen[course.id] = new Date().toISOString(); changed = true; }
    return { ...course, firstSeenAt: seen[course.id] };
  });
  if (changed) { try { localStorage.setItem(key, JSON.stringify(seen)); } catch { /* stockage plein */ } }
  return stamped;
}

function createCourseId(title, existingCourses) {
  const baseId = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "formation";
  let id = baseId;
  let suffix = 2;
  while (existingCourses.some((course) => course.id === id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  return id;
}

function createModule(courseId, title, description) {
  const moduleId = `${courseId}-module-1`;
  return {
    id: moduleId,
    title: "Module 1 — Introduction",
    order: 1,
    duration: "",
    resources: [],
    quiz: {
      id: `${moduleId}-quiz`,
      title: "Quiz — Introduction",
      passingScore: 70,
      required: false,
      questions: [],
    },
    chapters: [{
      id: `${courseId}-introduction`,
      title: "Introduction",
      content: description || title,
      videoUrl: "",
      videoEmbedUrl: "",
    }],
  };
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const [allCourses, setAllCourses] = useState(() => stampFirstSeen(getCatalogCourses({ includeUnpublished: true })));
  const route = resolveAdminRoute(location.pathname);
  const activeSection = route.kind === "page" ? route.group : "";
  const activePage = route.kind === "page" ? route.page : "";
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Rubriques déroulées (la rubrique de la page active l'est toujours) et mode réduit de la Sidebar.
  const [openGroups, setOpenGroups] = useState(() => new Set());
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 900px)").matches);
  useEffect(() => { const mq = window.matchMedia("(max-width: 900px)"); const on = (e) => setNarrow(e.matches); mq.addEventListener("change", on); return () => mq.removeEventListener("change", on); }, []);
  const [collapsedPref, setCollapsed] = useState(() => { try { const v = localStorage.getItem("learnspace_admin_sidebar"); return v ? v === "collapsed" : window.innerWidth < 1180; } catch { return false; } });
  // Sur mobile, la Sidebar est un menu latéral : le mode réduit ne s'applique pas.
  const collapsed = collapsedPref && !narrow;
  const toggleCollapsed = () => setCollapsed((value) => { const next = !value; try { localStorage.setItem("learnspace_admin_sidebar", next ? "collapsed" : "open"); } catch { /* stockage indisponible */ } return next; });
  const toggleGroup = (id) => setOpenGroups((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const [pendingCohortRequests, setPendingCohortRequests] = useState(0);
  const [isDark, setIsDark] = useState(() => { try { return localStorage.getItem("learnspace_admin_theme") === "dark"; } catch { return false; } });
  const toggleTheme = () => setIsDark((value) => { const next = !value; try { localStorage.setItem("learnspace_admin_theme", next ? "dark" : "light"); } catch { /* stockage indisponible */ } return next; });
  const [users, setUsers] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [stats, setStats] = useState(null);
  const [serverError, setServerError] = useState("");
  const [loadingData, setLoadingData] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const popoverRef = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all([listUsersApi(), listEnrollmentsApi(), getAdminStatsApi().catch(() => null)])
      .then(([usersData, enrollmentsData, statsData]) => {
        if (!active) return;
        setStats(statsData);
        setUsers(usersData.users || []);
        setEnrollments(enrollmentsData.enrollments || []);
      })
      .catch((err) => active && setServerError(err.message || "erreur réseau"))
      .finally(() => active && setLoadingData(false));
    return () => { active = false; };
  }, []);

  // Compteur des demandes d'inscription en attente (données réelles), actualisé à chaque action sur les cohortes.
  useEffect(() => {
    let active = true;
    const refresh = () => getCohortStatsApi().then((d) => active && setPendingCohortRequests(d.totals?.pending || 0)).catch(() => {});
    refresh();
    window.addEventListener(COHORTS_CHANGED, refresh);
    return () => { active = false; window.removeEventListener(COHORTS_CHANGED, refresh); };
  }, []);
  // Le menu reste ouvert tant qu'une de ses sous-pages est active.
  useEffect(() => { if (activeSection) setOpenGroups((current) => (current.has(activeSection) ? current : new Set(current).add(activeSection))); }, [activeSection]);

  useEffect(() => {
    function close(event) {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) { setNotifOpen(false); setSearchOpen(false); }
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [imageInputMode, setImageInputMode] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  const filteredCourses = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    if (!query) return allCourses;
    return allCourses.filter((course) =>
      `${course.title} ${course.category} ${course.instructor}`.toLocaleLowerCase("fr").includes(query),
    );
  }, [allCourses, search]);

  const publishedCount = allCourses.filter((course) => course.isPublished !== false).length;
  const draftCount = allCourses.length - publishedCount;
  const moduleCount = allCourses.reduce((total, course) => total + (course.modules?.length || 0), 0);
  const group = findGroup(activeSection);
  const pageTitle = route.kind === "notfound" ? "Page introuvable"
    : activeSection === "overview" ? "Vue d’ensemble"
    : activePage === "detail" ? "Détails de la cohorte"
    : group?.pages.find((p) => p.id === activePage)?.label || "Administration";
  const navigationSections = ADMIN_NAV.flatMap((g) => g.pages.map((p) => ({ id: `${g.id}-${p.id}`, label: p.label, to: adminPath(g.id, p.id) })));

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLocaleLowerCase("fr");
    if (q.length < 2) return [];
    const has = (text) => String(text || "").toLocaleLowerCase("fr").includes(q);
    return [
      ...allCourses.filter((c) => has(c.title) || has(c.category) || has(c.instructor)).slice(0, 4).map((c) => ({ key: `c-${c.id}`, label: c.title, hint: "Formation", to: "/admin/formations/liste" })),
      ...users.filter((u) => has(u.name) || has(u.email)).slice(0, 4).map((u) => ({ key: `u-${u.id}`, label: u.name, hint: u.role === "TEACHER" ? "Formateur" : u.role === "STUDENT" ? "Étudiant" : "Administrateur", to: u.role === "TEACHER" ? "/admin/teachers/liste" : "/admin/students/liste" })),
      ...navigationSections.filter((n) => has(n.label)).slice(0, 3).map((n) => ({ key: `n-${n.id}`, label: n.label, hint: "Page", to: n.to })),
    ];
  }, [globalQuery, allCourses, users]);

  const notifications = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86400000;
    const recent = (value) => (value ? new Date(value).getTime() : 0) >= weekAgo;
    const list = [];
    const drafts = allCourses.filter((c) => c.isPublished === false).length;
    if (drafts) list.push({ key: "drafts", text: `${drafts} formation(s) en brouillon à publier`, to: "/admin/formations/liste" });
    const newUsers = users.filter((u) => recent(u.created_at)).length;
    if (newUsers) list.push({ key: "users", text: `${newUsers} nouvel(s) utilisateur(s) cette semaine`, to: "/admin/students/nouveaux" });
    const newEnrollments = enrollments.filter((e) => recent(e.enrolled_at)).length;
    if (newEnrollments) list.push({ key: "enr", text: `${newEnrollments} nouvelle(s) inscription(s) cette semaine`, to: "/admin/formations/inscriptions" });
    return list;
  }, [allCourses, users, enrollments]);

  function handleLogout() {
    logoutDemoAccount();
    logout();
    navigate("/connexion");
  }

  function persistCourses(nextCourses) {
    saveCatalogCourses(nextCourses);
    setAllCourses(nextCourses);
  }

  function beginCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setImageInputMode(null);
    setImageFile(null);
    setImagePreview("");
    setError("");
    setNotice("");
  }

  function beginEdit(course) {
    setEditingId(course.id);
    const isDataUrl = course.image?.startsWith("data:");
    setForm({
      title: course.title || "",
      category: course.category || "",
      instructor: course.instructor || "",
      duration: course.duration || "",
      level: course.level || "Débutant",
      shortDescription: course.shortDescription || "",
      description: course.description || "",
      image: course.image || "",
    });
    setImageInputMode(isDataUrl ? "file" : "url");
    setImagePreview(isDataUrl ? course.image : "");
    setImageFile(null);
    setError("");
    setNotice("");
  }

  function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    const existing = editingId ? allCourses.find((course) => course.id === editingId) : null;
    const id = existing?.id || createCourseId(form.title, allCourses);
    const updatedCourse = {
      ...(existing || {
        id,
        color: "green",
        icon: "📘",
        modulesCount: 1,
        students: 0,
        rating: "Nouveau",
        objectives: [],
        quiz: [],
        modules: [createModule(id, form.title, form.description)],
      }),
      ...form,
      image: imageInputMode === "file" ? imagePreview : form.image.trim(),
      isPublished: existing?.isPublished ?? false,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    const nextCourses = existing
      ? allCourses.map((course) => course.id === editingId ? updatedCourse : course)
      : [updatedCourse, ...allCourses];

    try {
      persistCourses(nextCourses);
      setEditingId(updatedCourse.id);
      setForm({
        title: updatedCourse.title,
        category: updatedCourse.category,
        instructor: updatedCourse.instructor,
        duration: updatedCourse.duration,
        level: updatedCourse.level,
        shortDescription: updatedCourse.shortDescription,
        description: updatedCourse.description,
        image: updatedCourse.image,
      });
      setImageInputMode(updatedCourse.image?.startsWith("data:") ? "file" : "url");
      setImagePreview(updatedCourse.image?.startsWith("data:") ? updatedCourse.image : "");
      setNotice(existing ? "Formation mise à jour dans ce navigateur." : "Brouillon créé dans ce navigateur.");
    } catch {
      setError("Impossible d’enregistrer la formation dans le stockage local de ce navigateur.");
    }
  }

  function togglePublished(course) {
    const nextCourses = allCourses.map((item) =>
      item.id === course.id ? { ...item, isPublished: item.isPublished === false } : item,
    );
    try {
      persistCourses(nextCourses);
      setNotice(course.isPublished === false ? "Formation publiée dans ce navigateur." : "Formation dépubliée.");
      setError("");
    } catch {
      setError("Impossible de modifier le statut de publication dans ce navigateur.");
      setNotice("");
    }
  }

  function deleteCourse(course) {
    if (!window.confirm(`Supprimer « ${course.title} » de ce catalogue local ?`)) return;
    try {
      persistCourses(allCourses.filter((item) => item.id !== course.id));
      if (editingId === course.id) beginCreate();
      setNotice("Formation supprimée du catalogue local.");
      setError("");
    } catch {
      setError("Impossible de supprimer cette formation du stockage local.");
      setNotice("");
    }
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function handleImageModeChange(mode) {
    setImageInputMode(mode);
    if (mode === "url") {
      setImageFile(null);
      setImagePreview("");
    }
  }

  function handleImageFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setError("Seuls les formats PNG, JPG, JPEG et WEBP sont acceptés.");
      return;
    }
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setError("L’image ne doit pas dépasser 5 Mo.");
      return;
    }
    setError("");
    setImageFile(file);
    setImageInputMode("file");
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result);
    reader.readAsDataURL(file);
  }

  function clearImage() {
    setImageFile(null);
    setImagePreview("");
    setImageInputMode(null);
    setForm((current) => ({ ...current, image: "" }));
  }

  const tools = (section, view) => <AdminTools section={section} view={view} courses={allCourses} onSaveCourses={persistCourses} />;
  const soon = (title, missing, available) => <NotImplemented title={title} missing={missing} available={available} />;
  function renderPage() {
    const key = `${activeSection}/${activePage}`;
    switch (key) {
      // Cohortes (toutes les sous-pages sont gérées par AdminCohorts d'après l'URL)
      case "cohorts/liste": case "cohorts/creer": case "cohorts/demandes": case "cohorts/etudiants":
      case "cohorts/calendrier": case "cohorts/archivees": case "cohorts/statistiques": case "cohorts/detail":
        return <AdminCohorts users={users} courses={allCourses} />;
      case "cohorts/seances-video": return <AdminVideoSessions />;
      // Formations
      case "formations/categories": return tools("categories");
      case "formations/cours": return tools("modules", "cours");
      case "formations/lecons": return tools("modules", "lecons");
      case "formations/inscriptions": return tools("enrollments");
      // Étudiants
      case "students/liste": return <AdminStudents users={users} enrollments={enrollments} serverError={serverError} loading={loadingData} />;
      case "students/nouveaux": return <StudentsNew users={users} />;
      case "students/profils": return <StudentProfiles users={users} enrollments={enrollments} />;
      case "students/progression": return <StudentProgress users={users} enrollments={enrollments} />;
      case "students/resultats": return <QuizResults variant="students" />;
      // Formateurs
      case "teachers/liste": return <section className="admin-tools"><TeachersManager view="list" /></section>;
      case "teachers/ajouter": return <section className="admin-tools"><TeachersManager view="add" /></section>;
      case "teachers/formations": return <TeacherCourseAssign users={users} courses={allCourses} onSaveCourses={persistCourses} />;
      case "teachers/cohortes": return <TeacherCohortAssign users={users} />;
      case "teachers/suivi": return <TeacherFollowUp users={users} courses={allCourses} />;
      // Évaluations
      case "evaluations/quiz": return tools("quizzes");
      case "evaluations/devoirs": return <Assignments />;
      case "evaluations/examens": return <Exams />;
      case "evaluations/resultats": return <QuizResults variant="evaluations" />;
      case "evaluations/corrections": return soon("Corrections et évaluations", "Les étudiants ne peuvent pas encore rendre de devoir : il n’existe ni dépôt de travaux, ni notation manuelle, ni commentaires de correction.", "Déjà disponible : les quiz sont corrigés automatiquement et leurs résultats sont consultables dans « Résultats ».");
      case "evaluations/certificats": return tools("certificates");
      // Finance
      case "finance/paiements": return <Payments mode="paiements" />;
      case "finance/transactions": return <Payments mode="transactions" />;
      case "finance/historique": return <Payments mode="historique" />;
      case "finance/rapports": return <Payments mode="rapports" />;
      case "finance/factures": return soon("Factures", "Aucune facture n’est générée : il n’existe ni numérotation, ni modèle de facture, ni envoi par e-mail.", "Les paiements enregistrés sont consultables dans « Paiements » et « Transactions ».");
      // Communication
      case "communication/annonces": return <Announcements />;
      case "communication/notifications": return tools("notifications");
      case "communication/messages": return soon("Messages", "La plateforme n’a pas de messagerie interne : aucun envoi ni boîte de réception n’est disponible.", "Pour informer un groupe, publie une annonce dans une cohorte.");
      case "communication/etudiants": return soon("Communications avec les étudiants", "L’envoi d’e-mails ou de messages directs aux étudiants n’est pas encore possible.", "Les étudiants d’une cohorte reçoivent déjà les annonces publiées dans « Annonces ».");
      case "communication/formateurs": return soon("Communications avec les formateurs", "L’envoi d’e-mails ou de messages directs aux formateurs n’est pas encore possible.", "Les formateurs d’une cohorte voient les annonces publiées dans « Annonces ».");
      // Rapports
      case "reports/generales": return tools("reports");
      case "reports/formations": return <ReportFormations courses={allCourses} enrollments={enrollments} />;
      case "reports/cohortes": return <AdminCohorts users={users} courses={allCourses} forcePage="statistiques" />;
      case "reports/etudiants": return <ReportStudents users={users} enrollments={enrollments} />;
      case "reports/formateurs": return <TeacherFollowUp users={users} courses={allCourses} title="Rapports des formateurs" />;
      case "reports/export": return <ExportData users={users} courses={allCourses} enrollments={enrollments} />;
      // Paramètres
      case "settings/profil": return <AdminProfile />;
      case "settings/generaux": return tools("settings");
      case "settings/roles": return <Roles users={users} />;
      case "settings/permissions": return <Permissions />;
      case "settings/configuration": return tools("security");
      case "settings/journaux": return <SecurityLogs />;
      case "settings/video": return <VideoSettings />;
      default: return <NotFoundAdmin />;
    }
  }

  const initials = (user?.name || "Admin").split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <main className={`admin-dashboard ${collapsed ? "has-collapsed-sidebar" : ""}`} data-theme={isDark ? "dark" : "light"}>
      {sidebarOpen && <button className="admin-sidebar-overlay" type="button" onClick={() => setSidebarOpen(false)} aria-label="Fermer le menu" />}
      <aside className={`admin-sidebar ${sidebarOpen ? "is-open" : ""} ${collapsed ? "is-collapsed" : ""}`}>
        <Link className="admin-sidebar-brand" to="/">
          <span className="admin-logo-mark" aria-hidden="true" />
          <span className="admin-brand-text">Zion Académie<small>Administration</small></span>
        </Link>
        <nav className="admin-sidebar-nav" aria-label="Navigation administrateur">
          {ADMIN_NAV.map((item) => {
            const { id, label, icon: Icon, pages } = item;
            const single = pages.length === 1;
            const isActive = activeSection === id;
            const open = openGroups.has(id) && !collapsed;
            const badge = id === "cohorts" ? pendingCohortRequests : id === "communication" ? notifications.length : 0;
            const pageBadge = (pageId) => (id === "cohorts" && pageId === "demandes" ? pendingCohortRequests : id === "communication" && pageId === "notifications" ? notifications.length : 0);
            const firstPath = adminPath(id, pages[0].id);
            if (single || collapsed) {
              return (
                <Link key={id} className={`admin-nav-link ${isActive ? "is-active" : ""}`} to={firstPath} title={label} aria-label={label} aria-current={isActive ? "page" : undefined} onClick={() => setSidebarOpen(false)}>
                  <Icon size={17} /><span>{label}</span>
                  {badge > 0 && <em className="admin-nav-badge" aria-label={`${badge} en attente`}>{badge}</em>}
                </Link>
              );
            }
            return (
              <div className={`admin-nav-parent ${open ? "is-open" : ""}`} key={id}>
                <button type="button" className={`admin-nav-link admin-nav-toggle ${isActive ? "is-active" : ""}`} onClick={() => toggleGroup(id)} aria-expanded={open} aria-controls={`admin-sub-${id}`}>
                  <Icon size={17} /><span>{label}</span>
                  {badge > 0 && !open && <em className="admin-nav-badge" aria-label={`${badge} en attente`}>{badge}</em>}
                  <CohortChevron size={15} className="admin-nav-chevron" aria-hidden="true" />
                </button>
                <div className="admin-nav-sub" id={`admin-sub-${id}`} hidden={!open}>
                  {pages.map(({ id: subId, label: subLabel }) => {
                    const current = isActive && activePage === subId;
                    return (
                      <Link key={subId} className={`admin-nav-link admin-nav-sublink ${current ? "is-active" : ""}`} to={adminPath(id, subId)} aria-current={current ? "page" : undefined} onClick={() => setSidebarOpen(false)}>
                        <span>{subLabel}</span>
                        {pageBadge(subId) > 0 && <em className="admin-nav-badge" aria-label={`${pageBadge(subId)} en attente`}>{pageBadge(subId)}</em>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="admin-nav-group">
            <span className="admin-nav-label">Accès au site</span>
            <Link className="admin-nav-link" to="/"><House size={17} /><span>Accueil</span></Link>
            <Link className="admin-nav-link" to="/formations"><GraduationCap size={17} /><span>Catalogue public</span></Link>
          </div>
        </nav>
        <button type="button" className="admin-collapse-toggle" onClick={toggleCollapsed} aria-label={collapsed ? "Déplier la barre latérale" : "Réduire la barre latérale"} title={collapsed ? "Déplier" : "Réduire"}>
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}<span>Réduire le menu</span>
        </button>
        <button type="button" className="admin-logout-link" onClick={handleLogout} title="Déconnexion">
          <LogOut size={17} /><span>Déconnexion</span>
        </button>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar" ref={popoverRef}>
          <button type="button" className="admin-mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Ouvrir la navigation">
            <Menu size={20} />
          </button>
          <div className="admin-topbar-welcome">
            <strong>Bonjour{user?.name ? `, ${user.name.split(" ")[0]}` : ""}</strong>
            <span>Voici l’état de la plateforme Zion Académie</span>
          </div>
          <div className="admin-global-search">
            <BorderBeam size="line" colorVariant="colorful" theme={isDark ? "dark" : "light"} duration={3.1} borderRadius={20}>
              <div className="admin-search-field">
                <Search size={16} aria-hidden="true" />
                <input
                  value={globalQuery}
                  onChange={(event) => { setGlobalQuery(event.target.value); setSearchOpen(true); }}
                  onFocus={() => setSearchOpen(true)}
                  placeholder="Rechercher une formation, un utilisateur…"
                  aria-label="Recherche globale"
                />
              </div>
            </BorderBeam>
            {searchOpen && globalQuery.trim().length >= 2 && (
              <div className="admin-popover admin-search-results">
                {searchResults.length ? searchResults.map((result) => (
                  <Link key={result.key} to={result.to} onClick={() => { setSearchOpen(false); setGlobalQuery(""); }}>
                    <span>{result.label}</span><small>{result.hint}</small>
                  </Link>
                )) : <p>Aucun résultat</p>}
              </div>
            )}
          </div>
          <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
          <div className="admin-notif">
            <button type="button" className="admin-icon-button" onClick={() => setNotifOpen((open) => !open)} aria-label="Notifications" aria-expanded={notifOpen}>
              <Bell size={18} />{notifications.length > 0 && <i className="admin-notif-dot" />}
            </button>
            {notifOpen && (
              <div className="admin-popover admin-notif-panel">
                <strong>Notifications</strong>
                {notifications.length ? notifications.map((item) => (
                  <Link key={item.key} to={item.to} onClick={() => setNotifOpen(false)}>{item.text}</Link>
                )) : <p>Rien de nouveau pour le moment.</p>}
                <Link className="admin-notif-all" to="/admin/communication/notifications" onClick={() => setNotifOpen(false)}>Voir la page Notifications</Link>
              </div>
            )}
          </div>
          <Link className="admin-profile" to="/profil" aria-label="Mon profil">
            <span className="admin-avatar">{initials}</span>
            <span className="admin-profile-text"><strong>{user?.name || "Administrateur"}</strong><small>Administrateur</small></span>
          </Link>
        </header>

        <div className="admin-content">
          <section className="admin-heading">
            <div>
              <h1>{pageTitle}</h1>
              <p>{activeSection === "overview" ? "Indicateurs et activité de la plateforme en un coup d’œil." : group && group.pages.length > 1 ? `${group.label}` : `Section « ${pageTitle} ».`}</p>
            </div>
            {activeSection === "overview" ? (
              <button type="button" className="admin-create-button" onClick={() => navigate("/admin/formations")}>
                <BookOpen size={17} /> Gérer les formations
              </button>
            ) : activeSection === "formations" ? (
              <button type="button" className="admin-create-button" onClick={() => { beginCreate(); navigate("/admin/formations/creer"); }}>
                <Plus size={17} /> Nouvelle formation
              </button>
            ) : null}
          </section>

        {route.kind === "redirect" ? (
          <Navigate to={route.to} replace />
        ) : route.kind === "notfound" ? (
          <NotFoundAdmin />
        ) : activeSection === "overview" ? (
          <AdminOverview stats={stats} courses={allCourses} users={users} enrollments={enrollments} serverError={serverError} loading={loadingData} />
        ) : activeSection === "formations" && (activePage === "liste" || activePage === "creer") ? (
        <div className="admin-workspace is-single">
          {activePage === "liste" && <section className="admin-catalog">
            <div className="admin-section-heading">
              <div><h2>Catalogue</h2><p>{filteredCourses.length} formation(s)</p></div>
              <label className="admin-search">
                <Search size={16} aria-hidden="true" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher..." aria-label="Rechercher une formation" />
              </label>
            </div>

            {notice && <p className="admin-feedback is-success" role="status">{notice}</p>}
            {error && <p className="admin-feedback is-error" role="alert">{error}</p>}

            {filteredCourses.length ? (
              <div className="admin-course-list">
                {filteredCourses.map((course) => (
                  <article className={`admin-course-row ${editingId === course.id ? "is-selected" : ""}`} key={course.id}>
                    <span className="admin-course-cover">
                      {course.image ? <img src={course.image} alt="" /> : <span>{course.icon || "📘"}</span>}
                    </span>
                    <div className="admin-course-copy">
                      <strong>{course.title}</strong>
                      <span>{course.category} · {course.instructor}</span>
                      <small>{course.modules?.length || 0} modules · {course.duration}</small>
                    </div>
                    <span className={`admin-publish-status ${course.isPublished === false ? "is-draft" : "is-published"}`}>
                      {course.isPublished === false ? "Brouillon" : "Publiée"}
                    </span>
                    <div className="admin-course-actions">
                      <button type="button" onClick={() => togglePublished(course)} aria-label={course.isPublished === false ? `Publier ${course.title}` : `Dépublier ${course.title}`}>
                        {course.isPublished === false ? <Eye size={16} /> : <EyeOff size={16} />}
                      </button>
                      <button type="button" onClick={() => { beginEdit(course); navigate("/admin/formations/creer"); }} aria-label={`Modifier ${course.title}`}><Pencil size={16} /></button>
                      <button type="button" onClick={() => deleteCourse(course)} aria-label={`Supprimer ${course.title}`}><Trash2 size={16} /></button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="admin-empty"><Users size={22} /><strong>Aucune formation trouvée</strong><span>Modifie la recherche ou crée une formation.</span></div>
            )}
          </section>}

          {activePage === "creer" && <section className="admin-editor">
            <header className="admin-editor-heading">
              <div><span className="admin-eyebrow">{editingId ? "MODIFICATION" : "NOUVEAU CONTENU"}</span><h2>{editingId ? "Modifier la formation" : "Créer une formation"}</h2></div>
              <button type="button" onClick={beginCreate} aria-label="Effacer le formulaire"><X size={17} /></button>
            </header>
            <form onSubmit={handleSubmit}>
              <label>Titre de la formation<input name="title" value={form.title} onChange={updateField} required maxLength={100} /></label>
              <div className="admin-form-row">
                <label>Catégorie<input name="category" value={form.category} onChange={updateField} required maxLength={60} /></label>
                <label>Niveau<select name="level" value={form.level} onChange={updateField}><option>Débutant</option><option>Intermédiaire</option><option>Avancé</option></select></label>
              </div>
              <div className="admin-form-row">
                <label>Formateur<input name="instructor" value={form.instructor} onChange={updateField} required maxLength={80} /></label>
                <label>Durée<input name="duration" value={form.duration} onChange={updateField} required placeholder="Ex. 6 heures" maxLength={30} /></label>
              </div>
              <fieldset className="admin-image-fieldset">
                <legend>Image de la formation</legend>
                <div className="admin-image-tabs">
                  <button
                    type="button"
                    className={`admin-image-tab ${imageInputMode === "url" ? "is-active" : ""}`}
                    onClick={() => handleImageModeChange("url")}
                  >
                    <Globe size={15} /> Ajouter par URL
                  </button>
                  <button
                    type="button"
                    className={`admin-image-tab ${imageInputMode === "file" ? "is-active" : ""}`}
                    onClick={() => handleImageModeChange("file")}
                  >
                    <Upload size={15} /> Importer depuis mon ordinateur
                  </button>
                </div>

                {imageInputMode === "url" && (
                  <>
                    <label>
                      URL de l’image<input name="image" type="url" value={form.image} onChange={updateField} placeholder="https://monsite.com/image.png" />
                    </label>
                    {form.image && (
                      <div className="admin-image-preview">
                        <img src={form.image} alt="Aperçu" />
                        <button type="button" className="admin-image-remove" onClick={clearImage} aria-label="Supprimer l’image">×</button>
                      </div>
                    )}
                  </>
                )}

                {imageInputMode === "file" && (
                  <>
                    <label className="admin-image-upload">
                      <Upload size={18} />
                      <span>Sélectionner une image (PNG, JPG, JPEG, WEBP)</span>
                      <input type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={handleImageFileChange} aria-label="Sélectionner une image" />
                    </label>
                    {imagePreview && (
                      <div className="admin-image-preview">
                        <img src={imagePreview} alt="Aperçu" />
                        <button type="button" className="admin-image-remove" onClick={clearImage} aria-label="Supprimer l’image">×</button>
                      </div>
                    )}
                  </>
                )}
              </fieldset>
              <label>Description courte<textarea name="shortDescription" value={form.shortDescription} onChange={updateField} required rows={2} maxLength={180} /></label>
              <label>Description complète<textarea name="description" value={form.description} onChange={updateField} required rows={4} maxLength={1200} /></label>
              {!editingId && <p className="admin-draft-hint">La nouvelle formation sera créée comme brouillon avec un module d’introduction. Tu pourras la publier depuis le catalogue.</p>}
              <button type="submit" className="admin-save-button"><Check size={16} /> {editingId ? "Enregistrer les modifications" : "Créer le brouillon"}</button>
            </form>
          </section>}
        </div>
        ) : (
          renderPage()
        )}
        <footer className="admin-footer">Zion Académie · Administration</footer>
      </div>
      </div>
    </main>
  );
}
