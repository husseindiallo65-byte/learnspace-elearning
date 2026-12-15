import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown as CohortChevron } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
import AdminOverview from "./AdminOverview.jsx";
import AdminStudents from "./AdminStudents.jsx";
import AdminCohorts from "./AdminCohorts.jsx";
import { COHORTS_CHANGED, COHORT_PAGES, cohortPageFromPath } from "./cohortPages.js";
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
  const activeSection = location.pathname.replace(/^\/admin\/?/, "").split("/")[0] || "overview";
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cohortMenuOpen, setCohortMenuOpen] = useState(false);
  const [pendingCohortRequests, setPendingCohortRequests] = useState(0);
  const cohortPage = cohortPageFromPath(location.pathname);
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
  useEffect(() => { if (activeSection === "cohorts") setCohortMenuOpen(true); }, [activeSection]);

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
  const navigationGroups = [
    { label: "Pilotage", items: [
      { id: "overview", label: "Vue d’ensemble", icon: LayoutDashboard },
      { id: "reports", label: "Rapports et statistiques", icon: ChartNoAxesCombined },
      { id: "notifications", label: "Notifications", icon: Bell },
    ] },
    { label: "Utilisateurs", items: [
      { id: "students", label: "Gestion des étudiants", icon: Users },
      { id: "users", label: "Gestion des formateurs", icon: Presentation },
      { id: "cohorts", label: "Gestion des cohortes", icon: UsersRound, children: COHORT_PAGES },
      { id: "enrollments", label: "Gestion des inscriptions", icon: GraduationCap },
    ] },
    { label: "Contenus", items: [
      { id: "formations", label: "Gestion des formations", icon: BookOpen },
      { id: "courses", label: "Gestion des cours", icon: CirclePlay },
      { id: "categories", label: "Gestion des catégories", icon: Layers3 },
      { id: "quizzes", label: "Quiz et évaluations", icon: Brain },
      { id: "certificates", label: "Gestion des certificats", icon: Check },
    ] },
    { label: "Administration", items: [
      { id: "settings", label: "Paramètres", icon: Settings },
      { id: "security", label: "Sécurité", icon: ShieldAlert },
    ] },
  ];
  const navigationSections = navigationGroups.flatMap((group) => group.items).concat({ id: "modules", label: "Modules et chapitres", icon: ClipboardList });
  const sectionTitles = Object.fromEntries(navigationSections.map(({ id, label }) => [id, label]));
  const pageTitle = activeSection === "cohorts"
    ? (COHORT_PAGES.find((p) => p.id === cohortPage)?.label || "Détails de la cohorte")
    : sectionTitles[activeSection] || "Administration";

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLocaleLowerCase("fr");
    if (q.length < 2) return [];
    const has = (text) => String(text || "").toLocaleLowerCase("fr").includes(q);
    return [
      ...allCourses.filter((c) => has(c.title) || has(c.category) || has(c.instructor)).slice(0, 4).map((c) => ({ key: `c-${c.id}`, label: c.title, hint: "Formation", to: "/admin/formations" })),
      ...users.filter((u) => has(u.name) || has(u.email)).slice(0, 4).map((u) => ({ key: `u-${u.id}`, label: u.name, hint: u.role === "TEACHER" ? "Formateur" : u.role === "STUDENT" ? "Étudiant" : "Administrateur", to: u.role === "TEACHER" ? "/admin/users" : "/admin/students" })),
      ...navigationSections.filter((n) => has(n.label)).slice(0, 3).map((n) => ({ key: `n-${n.id}`, label: n.label, hint: "Page", to: n.id === "overview" ? "/admin" : `/admin/${n.id}` })),
    ];
  }, [globalQuery, allCourses, users]);

  const notifications = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86400000;
    const recent = (value) => (value ? new Date(value).getTime() : 0) >= weekAgo;
    const list = [];
    const drafts = allCourses.filter((c) => c.isPublished === false).length;
    if (drafts) list.push({ key: "drafts", text: `${drafts} formation(s) en brouillon à publier`, to: "/admin/formations" });
    const newUsers = users.filter((u) => recent(u.created_at)).length;
    if (newUsers) list.push({ key: "users", text: `${newUsers} nouvel(s) utilisateur(s) cette semaine`, to: "/admin/students" });
    const newEnrollments = enrollments.filter((e) => recent(e.enrolled_at)).length;
    if (newEnrollments) list.push({ key: "enr", text: `${newEnrollments} nouvelle(s) inscription(s) cette semaine`, to: "/admin/enrollments" });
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

  const initials = (user?.name || "Admin").split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <main className="admin-dashboard" data-theme={isDark ? "dark" : "light"}>
      {sidebarOpen && <button className="admin-sidebar-overlay" type="button" onClick={() => setSidebarOpen(false)} aria-label="Fermer le menu" />}
      <aside className={`admin-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <Link className="admin-sidebar-brand" to="/">
          <span className="admin-logo-mark" aria-hidden="true" />
          <span className="admin-brand-text">Zion Académie<small>Administration</small></span>
        </Link>
        <nav className="admin-sidebar-nav" aria-label="Navigation administrateur">
          {navigationGroups.map((group) => (
            <div className="admin-nav-group" key={group.label}>
              <span className="admin-nav-label">{group.label}</span>
              {group.items.map(({ id, label, icon: Icon, children }) => children ? (
                <div className={`admin-nav-parent ${cohortMenuOpen ? "is-open" : ""}`} key={id}>
                  <button
                    type="button"
                    className={`admin-nav-link admin-nav-toggle ${activeSection === id ? "is-active" : ""}`}
                    onClick={() => setCohortMenuOpen((open) => !open)}
                    aria-expanded={cohortMenuOpen}
                    aria-controls="admin-cohorts-submenu"
                  >
                    <Icon size={17} /><span>{label}</span>
                    {pendingCohortRequests > 0 && !cohortMenuOpen && <em className="admin-nav-badge" aria-label={`${pendingCohortRequests} demande(s) en attente`}>{pendingCohortRequests}</em>}
                    <CohortChevron size={15} className="admin-nav-chevron" aria-hidden="true" />
                  </button>
                  {cohortMenuOpen && (
                    <div className="admin-nav-sub" id="admin-cohorts-submenu">
                      {children.map(({ id: subId, label: subLabel, icon: SubIcon }) => (
                        <Link
                          key={subId}
                          className={`admin-nav-link admin-nav-sublink ${activeSection === id && cohortPage === subId ? "is-active" : ""}`}
                          to={`/admin/${id}/${subId}`}
                          aria-current={activeSection === id && cohortPage === subId ? "page" : undefined}
                          onClick={() => setSidebarOpen(false)}
                        >
                          <SubIcon size={15} /><span>{subLabel}</span>
                          {subId === "demandes" && pendingCohortRequests > 0 && <em className="admin-nav-badge" aria-label={`${pendingCohortRequests} en attente`}>{pendingCohortRequests}</em>}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  className={`admin-nav-link ${activeSection === id || (id === "courses" && activeSection === "modules") ? "is-active" : ""}`}
                  to={id === "overview" ? "/admin" : `/admin/${id}`}
                  onClick={() => setSidebarOpen(false)}
                  key={id}
                >
                  <Icon size={17} /><span>{label}</span>
                </Link>
              ))}
            </div>
          ))}
          <div className="admin-nav-group">
            <span className="admin-nav-label">Accès au site</span>
            <Link className="admin-nav-link" to="/"><House size={17} /><span>Accueil</span></Link>
            <Link className="admin-nav-link" to="/formations"><GraduationCap size={17} /><span>Catalogue public</span></Link>
          </div>
        </nav>
        <button type="button" className="admin-logout-link" onClick={handleLogout}>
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
                <Link className="admin-notif-all" to="/admin/notifications" onClick={() => setNotifOpen(false)}>Voir la page Notifications</Link>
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
              <p>{activeSection === "overview" ? "Indicateurs et activité de la plateforme en un coup d’œil." : activeSection === "cohorts" ? "Gestion des cohortes : groupes, demandes, étudiants, calendrier et statistiques." : `Section « ${pageTitle} ».`}</p>
            </div>
            {activeSection === "overview" ? (
              <button type="button" className="admin-create-button" onClick={() => navigate("/admin/formations")}>
                <BookOpen size={17} /> Gérer les formations
              </button>
            ) : activeSection === "formations" ? (
              <button type="button" className="admin-create-button" onClick={beginCreate}>
                <Plus size={17} /> Nouvelle formation
              </button>
            ) : null}
          </section>

        {activeSection === "overview" ? (
          <AdminOverview stats={stats} courses={allCourses} users={users} enrollments={enrollments} serverError={serverError} loading={loadingData} />
        ) : activeSection === "cohorts" ? (
          <AdminCohorts users={users} courses={allCourses} />
        ) : activeSection === "students" ? (
          <AdminStudents users={users} enrollments={enrollments} serverError={serverError} loading={loadingData} />
        ) : activeSection === "formations" ? (
        <div className="admin-workspace">
          <section className="admin-catalog">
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
                      <button type="button" onClick={() => beginEdit(course)} aria-label={`Modifier ${course.title}`}><Pencil size={16} /></button>
                      <button type="button" onClick={() => deleteCourse(course)} aria-label={`Supprimer ${course.title}`}><Trash2 size={16} /></button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="admin-empty"><Users size={22} /><strong>Aucune formation trouvée</strong><span>Modifie la recherche ou crée une formation.</span></div>
            )}
          </section>

          <section className="admin-editor">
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
          </section>
        </div>
        ) : (
          <AdminTools section={activeSection === "courses" ? "modules" : activeSection} courses={allCourses} onSaveCourses={persistCourses} />
        )}
        <footer className="admin-footer">Zion Académie · Administration</footer>
      </div>
      </div>
    </main>
  );
}
