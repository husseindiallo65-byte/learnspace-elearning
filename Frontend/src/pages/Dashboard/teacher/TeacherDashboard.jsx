import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  UserRound,
  Users,
  UsersRound,
  X,
  Film,
  Radio,
} from "lucide-react";
import { useAuth } from "../../../auth/AuthContext.jsx";
import { getSiteSettings } from "../../../utils/adminSettings.js";
import NotFound from "../../NotFound.jsx";
import { Avatar, BACK, EXPO, Pane, PaneHead, RiseTitle, useOutsideClose } from "../student/ui.jsx";
import CohortsSection from "../../../components/cohorts/CohortsSection.jsx";
import LiveSessions from "../../../components/live/LiveSessions.jsx";
import Replays from "../../../components/live/Replays.jsx";
import useTeacherData from "./useTeacherData.js";
import { AssistanceView, CoursView, OverviewView, QuizView, StudentsView } from "./views.jsx";
import logoUrl from "../../../assets/logo.png";
import "../student/student-dashboard.css";

const SECTIONS = {
  apercu: { label: "Vue d'ensemble", icon: LayoutDashboard },
  cours: { label: "Mes cours", icon: BookOpen },
  etudiants: { label: "Mes étudiants", icon: Users },
  cohortes: { label: "Mes cohortes", icon: UsersRound },
  seances: { label: "Mes séances", icon: Radio },
  enregistrements: { label: "Mes enregistrements", icon: Film },
  quiz: { label: "Quiz", icon: ClipboardCheck },
  parametres: { label: "Paramètres", icon: Settings },
  assistance: { label: "Assistance", icon: LifeBuoy },
};
const MAIN_NAV = ["apercu", "cours", "etudiants", "cohortes", "seances", "enregistrements", "quiz"];
const PALETTES = [
  { id: "sage", label: "Sauge", swatch: "#00f08b" },
  { id: "ocean", label: "Océan", swatch: "#2a6f9a" },
  { id: "pastel", label: "Pastel", swatch: "#8ec3ea" },
  { id: "mono", label: "Noir & blanc", swatch: "#121212" },
];
// Mêmes préférences d'apparence que l'espace étudiant.
const THEME_KEY = "learnspace-student-theme";
const PALETTE_KEY = "learnspace-student-palette";
const hrefOf = (id) => (id === "apercu" ? "/dashboard/teacher" : `/dashboard/teacher/${id}`);

function SidebarContent({ name, onNavigate, onLogout }) {
  const itemClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[14px] font-semibold transition-colors ${isActive ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "cb-muted hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"}`;
  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <Link to="/" onClick={onNavigate} className="flex items-center gap-2.5 rounded-[14px] px-1 py-1" aria-label={`${name} — accueil du site`}>
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white p-[3px]"><img src={logoUrl} alt="" className="block h-full w-full object-contain" /></span>
        <b className="truncate text-[17px] font-bold tracking-[-0.02em]">{name}</b>
      </Link>
      <span className="cb-faint px-3 text-[11.5px] font-semibold uppercase tracking-wider">Espace enseignant</span>
      <nav aria-label="Navigation de l'espace enseignant" className="cb-scroll -mr-2 flex-1 overflow-y-auto pr-2">
        <ul className="grid gap-1">
          {MAIN_NAV.map((id) => {
            const { label, icon: Icon } = SECTIONS[id];
            return (
              <li key={id}>
                <NavLink to={hrefOf(id)} end={id === "apercu"} onClick={onNavigate} className={itemClass}><Icon size={18} aria-hidden="true" /> {label}</NavLink>
              </li>
            );
          })}
        </ul>
        <hr className="my-3 border-[var(--cb-line)]" />
        <ul className="grid gap-1">
          {["parametres", "assistance"].map((id) => {
            const { label, icon: Icon } = SECTIONS[id];
            return (
              <li key={id}>
                <NavLink to={hrefOf(id)} onClick={onNavigate} className={itemClass}><Icon size={18} aria-hidden="true" /> {label}</NavLink>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={onLogout} className="cb-muted flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left text-[14px] font-semibold transition-colors hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)]">
              <LogOut size={18} aria-hidden="true" /> Déconnexion
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

function SettingsView({ theme, palette, onTheme, onPalette, user }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Pane i={0}>
        <PaneHead title="Apparence" sub="Ces préférences sont enregistrées sur cet appareil." />
        <h3 className="mb-2 text-[13.5px] font-semibold">Thème</h3>
        <div className="cb-well mb-5 inline-flex rounded-full p-1" role="radiogroup" aria-label="Thème">
          {[["light", "Clair", Sun], ["dark", "Sombre", Moon]].map(([id, label, Icon]) => (
            <button key={id} type="button" role="radio" aria-checked={theme === id} onClick={() => onTheme(id)} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold ${theme === id ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "cb-muted"}`}>
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <h3 className="mb-2 text-[13.5px] font-semibold">Palette de couleurs</h3>
        <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Palette">
          {PALETTES.map((item) => (
            <button key={item.id} type="button" role="radio" aria-checked={palette === item.id} onClick={() => onPalette(item.id)} className="cb-btn" style={palette === item.id ? { boxShadow: "inset 0 0 0 2px var(--cb-text)" } : undefined}>
              <span className="h-4 w-4 rounded-full" style={{ background: item.swatch }} aria-hidden="true" /> {item.label}
            </button>
          ))}
        </div>
      </Pane>
      <Pane i={1}>
        <PaneHead title="Mon compte" sub="Informations du compte connecté." />
        <div className="flex items-center gap-4">
          <Avatar name={user.name} size={64} />
          <div className="min-w-0">
            <b className="block truncate text-[16px]">{user.name}</b>
            <span className="cb-muted block truncate text-[13.5px]">{user.email}</span>
            <span className="cb-well mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold">Enseignant</span>
          </div>
        </div>
        <p className="cb-muted mt-4 text-[13px]">Pour modifier ton nom, ton e-mail ou ton mot de passe, contacte l'administration.</p>
      </Pane>
    </div>
  );
}

export default function TeacherDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();
  const section = params["*"]?.split("/")[0] || "apercu";
  const data = useTeacherData();
  const siteName = getSiteSettings().name;

  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "light");
  const [palette, setPalette] = useState(() => localStorage.getItem(PALETTE_KEY) || "sage");
  const [drawer, setDrawer] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => { localStorage.setItem(THEME_KEY, theme); }, [theme]);
  useEffect(() => { localStorage.setItem(PALETTE_KEY, palette); }, [palette]);
  useEffect(() => { setDrawer(false); setBell(false); setMenu(false); setQuery(""); }, [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = drawer ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawer]);

  const closeBell = useCallback(() => setBell(false), []);
  const closeMenu = useCallback(() => setMenu(false), []);
  const bellRef = useOutsideClose(bell, closeBell);
  const menuRef = useOutsideClose(menu, closeMenu);
  const searchRef = useOutsideClose(Boolean(query), useCallback(() => setQuery(""), []));

  const doLogout = () => { logout(); navigate("/connexion", { replace: true }); };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return [
      ...data.courses.filter((c) => c.title.toLowerCase().includes(q)).map((c) => ({ key: c.key, title: c.title, hint: "Cours", to: "/dashboard/teacher/cours", icon: BookOpen })),
      ...data.students.filter((s) => `${s.name} ${s.email}`.toLowerCase().includes(q)).map((s) => ({ key: `s-${s.id}`, title: s.name, hint: `Étudiant · ${s.email}`, to: "/dashboard/teacher/etudiants", icon: UserRound })),
    ].slice(0, 8);
  }, [query, data.courses, data.students]);

  if (!user) return null;
  if (section !== "apercu" && !SECTIONS[section]) return <NotFound />;

  const firstName = String(user.name || "").split(/\s+/)[0] || "toi";
  const title = section === "apercu" ? `Bonjour ${firstName}` : SECTIONS[section].label;

  const views = {
    apercu: <OverviewView data={data} />,
    cours: <CoursView data={data} />,
    etudiants: <StudentsView data={data} />,
    cohortes: <CohortsSection role="teacher" basePath="/dashboard/teacher/cohortes" />,
    seances: <LiveSessions role="teacher" cohortPath="/dashboard/teacher/cohortes" />,
    enregistrements: <Replays role="teacher" />,
    quiz: <QuizView data={data} />,
    parametres: <SettingsView theme={theme} palette={palette} onTheme={setTheme} onPalette={setPalette} user={user} />,
    assistance: <AssistanceView />,
  };

  return (
    <MotionConfig reducedMotion="user">
      <div data-theme={theme} data-palette={palette} className="cb relative isolate min-h-[100dvh] w-full overflow-x-clip">
        <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true"><i /><i /><i /></div>
        <a href="#cb-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-[var(--cb-pill)] focus:px-4 focus:py-2 focus:text-[var(--cb-on-pill)]">Aller au contenu</a>

        <aside className="cb-pane fixed bottom-4 left-4 top-4 z-30 hidden w-[256px] overflow-hidden lg:block" aria-label="Menu latéral">
          <SidebarContent name={siteName} onLogout={doLogout} />
        </aside>

        <AnimatePresence>
          {drawer && (
            <>
              <motion.div className="fixed inset-0 z-40 bg-black/45 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} aria-hidden="true" />
              <motion.aside role="dialog" aria-modal="true" aria-label="Menu" className="cb-float fixed inset-y-0 left-0 z-50 w-[min(300px,86vw)] overflow-hidden lg:hidden" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.45, ease: EXPO }}>
                <button type="button" className="cb-btn cb-btn-ghost absolute right-2 top-2 !h-9 !w-9 !p-0" onClick={() => setDrawer(false)} aria-label="Fermer le menu"><X size={18} /></button>
                <SidebarContent name={siteName} onNavigate={() => setDrawer(false)} onLogout={doLogout} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <div className="lg:pl-[288px]">
          <motion.header className="sticky top-0 z-20 flex items-center gap-2.5 px-4 py-3 sm:px-6 lg:px-7 lg:py-4" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EXPO }}>
            <button type="button" className="cb-btn !h-11 !w-11 !p-0 lg:hidden" onClick={() => setDrawer(true)} aria-label="Ouvrir le menu" aria-expanded={drawer}><Menu size={20} /></button>

            <div ref={searchRef} className="relative min-w-0 max-w-[460px] flex-1">
              <Search size={16} className="cb-faint pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && results[0]) navigate(results[0].to); }} placeholder="Rechercher un cours ou un étudiant…" aria-label="Rechercher un cours ou un étudiant" className="cb-input !h-11 !rounded-full !pl-10" />
              <AnimatePresence>
                {query.trim().length >= 2 && (
                  <motion.div className="cb-float absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-[18px] p-1.5" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: BACK }} role="listbox" aria-label="Résultats de recherche">
                    {results.length ? results.map((item) => (
                      <Link key={item.key} to={item.to} role="option" className="cb-row flex items-center gap-3 rounded-[12px] p-2.5">
                        <item.icon size={16} className="cb-faint flex-none" aria-hidden="true" />
                        <span className="min-w-0"><b className="block truncate text-[13.5px]">{item.title}</b><small className="cb-faint block truncate text-xs">{item.hint}</small></span>
                      </Link>
                    )) : <p className="cb-muted p-3 text-[13px]">Aucun résultat pour « {query.trim()} ».</p>}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button type="button" className="cb-btn !h-11 !w-11 !rounded-full !p-0" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"}>
                {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>

              <div ref={bellRef} className="relative">
                <button type="button" className="cb-btn relative !h-11 !w-11 !rounded-full !p-0" onClick={() => { setBell((o) => !o); setMenu(false); }} aria-label={`Notifications${data.unread ? `, ${data.unread} nouvelles` : ""}`} aria-expanded={bell} aria-haspopup="dialog">
                  <Bell size={18} />
                  {data.unread > 0 && <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--cb-down)] px-1 text-[11px] font-bold text-white">{data.unread}</span>}
                </button>
                <AnimatePresence>
                  {bell && (
                    <motion.div role="dialog" aria-label="Notifications" className="cb-float absolute right-0 top-[calc(100%+10px)] z-30 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-[22px]" initial={{ opacity: 0, scale: 0.95, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.3, ease: BACK }}>
                      <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3.5">
                        <b className="text-sm font-bold">Activité récente</b>
                        <button type="button" className="text-[12.5px] font-semibold text-[var(--cb-primary-ink)] hover:underline" onClick={data.markSeen}>Tout marquer comme vu</button>
                      </div>
                      <ul className="cb-scroll max-h-[min(420px,60vh)] overflow-y-auto">
                        {data.activity.length ? data.activity.slice(0, 10).map((item) => (
                          <li key={item.id} className="border-b border-[var(--cb-line)] px-4 py-3 last:border-b-0">
                            <span className="block text-[13.5px]">{item.text}</span>
                            <small className="cb-faint text-xs">{new Date(item.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</small>
                          </li>
                        )) : <li className="cb-muted p-5 text-center text-[13px]">Aucune activité pour le moment.</li>}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div ref={menuRef} className="relative">
                <button type="button" className="grid h-11 w-11 place-items-center rounded-full bg-[var(--cb-glass-2)] p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]" onClick={() => { setMenu((o) => !o); setBell(false); }} aria-label="Mon compte" aria-expanded={menu} aria-haspopup="menu">
                  <Avatar name={user.name} size={38} />
                </button>
                <AnimatePresence>
                  {menu && (
                    <motion.div role="menu" className="cb-float absolute right-0 top-[calc(100%+10px)] z-30 w-[min(280px,calc(100vw-24px))] overflow-hidden rounded-[20px] p-2" initial={{ opacity: 0, scale: 0.95, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.3, ease: BACK }}>
                      <div className="flex items-center gap-3 p-3">
                        <Avatar name={user.name} size={44} />
                        <span className="min-w-0"><b className="block truncate text-[14.5px]">{user.name}</b><small className="cb-muted block truncate text-[12.5px]">{user.email}</small></span>
                      </div>
                      <hr className="border-[var(--cb-line)]" />
                      <Link role="menuitem" to="/dashboard/teacher/parametres" className="cb-row flex items-center gap-2.5 rounded-[12px] p-2.5 text-[13.5px] font-semibold"><Settings size={16} aria-hidden="true" /> Paramètres</Link>
                      <button role="menuitem" type="button" onClick={doLogout} className="cb-row flex w-full items-center gap-2.5 rounded-[12px] p-2.5 text-left text-[13.5px] font-semibold text-[var(--cb-down)]"><LogOut size={16} aria-hidden="true" /> Se déconnecter</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.header>

          <main id="cb-main" className="px-4 pb-12 sm:px-6 lg:px-7">
            <div className="mb-5 mt-1"><RiseTitle key={section} text={title} /></div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={section} exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}>
                {views[section]}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
