import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  GraduationCap,
  Heart,
  LifeBuoy,
  Mail,
  PlayCircle,
  Sparkles,
  Trash2,
  Radio,
} from "lucide-react";
import CohortBanner from "../../../components/cohorts/CohortBanner.jsx";
import { getSiteSettings } from "../../../utils/adminSettings.js";
import { dayKey } from "../../../utils/storage.js";
import { BarChart, EmptyState, Gauge, KpiTile, MiniBars, MiniRing, Pane, PaneHead, ProgressBar, Land } from "./ui.jsx";

const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DAYS_SHORT = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
const fmtDate = (value) => new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const fmtShort = (value) => new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

export const NOTICE_ICONS = { certificate: Award, quiz: ClipboardCheck, done: CheckCircle2, enroll: GraduationCap, live: Radio };

/* ── Briques communes ──────────────────────────────────────────────────── */
function CourseTile({ course, children }) {
  return (
    <article className="cb-pane grid min-w-0 grid-rows-[auto_1fr] overflow-hidden !rounded-[20px]">
      <div className="relative aspect-[16/8] overflow-hidden">
        <img src={course.image} alt="" className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" loading="lazy" />
        <span className="absolute left-3 top-3 rounded-full bg-[var(--cb-glass-3)] px-2.5 py-1 text-[11.5px] font-semibold">{course.category}</span>
      </div>
      <div className="grid content-start gap-3 p-4">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{course.title}</h3>
          <p className="cb-muted mt-0.5 text-[12.5px]">{course.instructor} · {course.level}</p>
        </div>
        {children}
      </div>
    </article>
  );
}

function ContinueRow({ course, i }) {
  return (
    <motion.li
      className="cb-row grid grid-cols-[88px_minmax(0,1fr)] items-center gap-4 rounded-[18px] p-2 max-sm:grid-cols-[64px_minmax(0,1fr)] sm:grid-cols-[112px_minmax(0,1fr)_auto]"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25 + i * 0.07, duration: 0.5 }}
    >
      <img src={course.image} alt="" className="aspect-[4/3] w-full rounded-[14px] object-cover" loading="lazy" />
      <div className="grid min-w-0 gap-1.5">
        <h3 className="truncate text-[14.5px] font-semibold">{course.title}</h3>
        <p className="cb-muted truncate text-[12.5px]">{course.instructor}</p>
        <div className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1"><ProgressBar value={course.percent} /></div>
          <b className="text-[12.5px]">{course.percent}%</b>
        </div>
        <p className="cb-faint truncate text-[12px]">
          {course.lastViewed ? `Dernière leçon : ${course.lastViewed.title}` : `Prochaine leçon : ${course.resume?.title || "—"}`}
        </p>
      </div>
      <Link to={course.resumeUrl} className="cb-btn cb-btn-ink cb-btn-sm max-sm:col-span-2 max-sm:w-full">
        <PlayCircle size={15} aria-hidden="true" /> Continuer le cours
      </Link>
    </motion.li>
  );
}

function RecommendedGrid({ courses }) {
  if (!courses.length) {
    return <EmptyState icon={Sparkles} title="Tu as déjà tout exploré" text="Toutes les formations disponibles font déjà partie de ton parcours." />;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {courses.map((course) => (
        <CourseTile key={course.id} course={course}>
          <Link to={`/formations/${course.id}`} className="cb-btn cb-btn-sm w-full">Découvrir</Link>
        </CourseTile>
      ))}
    </div>
  );
}

function NoticeList({ items, readIds, limit = 4 }) {
  if (!items.length) {
    return <EmptyState icon={Bell} title="Aucune notification" text="Tes résultats de quiz, inscriptions et certificats apparaîtront ici." />;
  }
  return (
    <ul className="grid gap-1">
      {items.slice(0, limit).map((item) => {
        const Icon = NOTICE_ICONS[item.kind] || Bell;
        const unread = !readIds.has(item.id);
        return (
          <li key={item.id}>
            <Link to={item.to} className="cb-row flex items-start gap-3 rounded-[14px] p-2">
              <span className="cb-well grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--cb-primary-ink)]"><Icon size={16} aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-[13.5px]">{item.text}</span>
                <small className="cb-faint text-xs">{fmtDate(item.date)}{unread ? " · nouveau" : ""}</small>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Deadlines({ data, limit = 4 }) {
  const items = data.quizzesToTake.slice(0, limit);
  if (!items.length) {
    return <EmptyState icon={CalendarDays} title="Rien à rendre pour le moment" text="Aucune échéance n'est enregistrée : les quiz à passer apparaîtront ici." />;
  }
  return (
    <ul className="grid gap-1">
      {items.map((course) => (
        <li key={course.id}>
          <Link to={`/formations/${course.id}`} className="cb-row flex items-center gap-3 rounded-[14px] p-2">
            <span className="cb-well grid h-9 w-9 flex-none place-items-center rounded-[12px] text-[var(--cb-primary-ink)]"><ClipboardCheck size={17} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[13.5px]">Quiz final — {course.title}</b>
              <small className="cb-faint text-xs">À passer · pas de date limite</small>
            </span>
            <ChevronRight size={16} className="cb-faint" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ── Vue d'ensemble ────────────────────────────────────────────────────── */
export function OverviewView({ data }) {
  const [metric, setMetric] = useState("minutes");
  const { followed, inProgress, finished, globalProgress, days, weeks } = data;
  const chartItems = days.map((day) => ({
    key: day.key,
    label: day.date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", ""),
    full: day.date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }),
    value: metric === "minutes" ? day.minutes : day.lessons,
  }));
  const weekItems = weeks.map((week) => ({
    key: week.start.toISOString(),
    label: fmtShort(week.start).replace(" ", " "),
    full: `Semaine du ${fmtShort(week.start)}`,
    value: week.lessons,
  }));
  const activeDays = days.filter((day) => day.active).length;
  const perCourse = followed.map((course) => course.percent);

  return (
    <div className="grid gap-4">
      <CohortBanner />
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <KpiTile i={0} tone="sky" label="Formations inscrites" value={followed.length} caption={followed.length ? "dans ton parcours" : "Aucune pour l'instant"}>
          <MiniBars values={perCourse.length ? perCourse : [0]} delay={0.5} />
        </KpiTile>
        <KpiTile i={1} tone="mint" label="Cours terminés" value={finished.length} caption={plural(followed.length, "formation suivie", "formations suivies")}>
          <MiniRing share={followed.length ? finished.length / followed.length : 0} delay={0.6} />
        </KpiTile>
        <KpiTile i={2} tone="lemon" label="Cours en cours" value={inProgress.length} caption={inProgress.length ? "à reprendre" : "Rien en cours"}>
          <MiniBars values={inProgress.length ? inProgress.slice(0, 5).map((course) => course.percent) : [0]} delay={0.7} />
        </KpiTile>
        <KpiTile i={3} tone="coral" label="Progression globale" value={globalProgress} format={(n) => `${Math.round(n)}%`} caption="moyenne de tes formations">
          <MiniRing share={globalProgress / 100} delay={0.8} />
        </KpiTile>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <Pane i={4} label="Reprendre mon apprentissage">
            <PaneHead title="Reprendre mon apprentissage" sub="Les formations que tu n'as pas encore terminées." action={inProgress.length > 0 && <Link to="/dashboard/student/formations" className="cb-btn cb-btn-ghost cb-btn-sm">Tout voir</Link>} />
            {inProgress.length ? (
              <ul className="grid gap-2">{inProgress.slice(0, 3).map((course, i) => <ContinueRow key={course.id} course={course} i={i} />)}</ul>
            ) : (
              <EmptyState
                icon={BookOpen}
                title={followed.length ? "Bravo, tout est terminé !" : "Commence ta première formation"}
                text={followed.length ? "Découvre de nouvelles formations pour continuer à progresser." : "Choisis une formation dans le catalogue : elle apparaîtra ici avec ta progression."}
                action={<Link to="/formations" className="cb-btn cb-btn-ink cb-btn-sm">Explorer les formations</Link>}
              />
            )}
          </Pane>

          <Pane i={5} label="Mon activité d'apprentissage">
            <PaneHead
              title="Mon activité d'apprentissage"
              sub="Enregistrée au fil de tes leçons : temps passé et leçons terminées."
              action={
                <div className="cb-well inline-flex rounded-full p-1" role="tablist" aria-label="Indicateur affiché">
                  {[["minutes", "Temps (min)"], ["lessons", "Leçons"]].map(([id, label]) => (
                    <button key={id} type="button" role="tab" aria-selected={metric === id} onClick={() => setMetric(id)} className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${metric === id ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "cb-muted"}`}>{label}</button>
                  ))}
                </div>
              }
            />
            <BarChart items={chartItems} unit={metric === "minutes" ? "min" : "leçon(s)"} emptyLabel="Aucune activité sur les 7 derniers jours" />
            <div className="mt-5 grid gap-5 border-t border-[var(--cb-line)] pt-4 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-[13.5px] font-semibold">Jours actifs <span className="cb-faint font-medium">· {activeDays}/7</span></h3>
                <ul className="flex gap-2" aria-label="Jours actifs de la semaine">
                  {days.map((day) => (
                    <li key={day.key} className="grid justify-items-center gap-1" title={day.date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}>
                      <span className="grid h-9 w-9 place-items-center rounded-full text-[12px] font-bold" style={{ background: day.active ? "var(--cb-primary)" : "var(--cb-well)", color: day.active ? "var(--cb-bg)" : "var(--cb-faint)" }}>
                        {day.active ? <CheckCircle2 size={16} aria-label="actif" /> : <span aria-label="inactif">·</span>}
                      </span>
                      <span className="cb-faint text-[11px]">{day.date.toLocaleDateString("fr-FR", { weekday: "narrow" })}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-[13.5px] font-semibold">Progression hebdomadaire <span className="cb-faint font-medium">· leçons / semaine</span></h3>
                <div className="flex h-[58px] items-end gap-1.5" role="img" aria-label={`Leçons terminées par semaine : ${weekItems.map((w) => w.value).join(", ")}`}>
                  {weekItems.map((week, i) => {
                    const max = Math.max(1, ...weekItems.map((w) => w.value));
                    return (
                      <span key={week.key} className="cb-well relative flex h-full flex-1 items-end overflow-hidden rounded-[6px]" title={`${week.full} : ${week.value}`}>
                        <motion.span className="w-full rounded-[6px]" style={{ background: i === weekItems.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)" }} initial={{ height: 0 }} animate={{ height: `${week.value ? Math.max(12, (week.value / max) * 100) : 0}%` }} transition={{ duration: 0.9, delay: 0.4 + i * 0.05 }} />
                      </span>
                    );
                  })}
                </div>
                <p className="cb-faint mt-1.5 text-xs">Total : {plural(data.activity.completions.length, "leçon terminée", "leçons terminées")} · {data.totalMinutes} min d'étude</p>
              </div>
            </div>
          </Pane>
        </div>

        <div className="grid min-w-0 content-start gap-4">
          <Pane i={6} label="Progression globale" className="cb-ocean">
            <PaneHead title="Progression globale" sub={followed.length ? plural(followed.length, "formation suivie", "formations suivies") : "Inscris-toi pour démarrer"} />
            <Gauge score={globalProgress} caption="de ton parcours" />
          </Pane>
          <Pane i={7} label="Mes prochaines échéances">
            <PaneHead title="Mes prochaines échéances" action={<Link to="/dashboard/student/calendrier" className="cb-btn cb-btn-ghost cb-btn-sm">Calendrier</Link>} />
            <Deadlines data={data} />
          </Pane>
          <Pane i={8} label="Notifications récentes">
            <PaneHead title="Notifications récentes" />
            <NoticeList items={data.notifications} readIds={data.readIds} />
          </Pane>
        </div>
      </div>

      <Pane i={9} label="Formations recommandées">
        <PaneHead title="Formations recommandées" sub="Des formations de la plateforme à découvrir." action={<Link to="/formations" className="cb-btn cb-btn-ghost cb-btn-sm">Tout le catalogue</Link>} />
        <RecommendedGrid courses={data.recommended.slice(0, 4)} />
      </Pane>
    </div>
  );
}

/* ── Mes formations ────────────────────────────────────────────────────── */
export function FormationsView({ data }) {
  if (!data.followed.length) {
    return <Pane><EmptyState icon={GraduationCap} title="Aucune formation pour l'instant" text="Ouvre une formation du catalogue : elle sera ajoutée à ton parcours." action={<Link to="/formations" className="cb-btn cb-btn-ink cb-btn-sm">Explorer les formations</Link>} /></Pane>;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {data.followed.map((course, i) => (
        <Land key={course.id} as="div" i={i}>
          <CourseTile course={course}>
            <div className="flex items-center gap-2.5"><div className="min-w-0 flex-1"><ProgressBar value={course.percent} /></div><b className="text-[12.5px]">{course.percent}%</b></div>
            <p className="cb-faint text-xs">{course.completed}/{course.chapters.length} leçons · {course.duration}</p>
            <div className="flex gap-2">
              <Link to={course.resumeUrl} className="cb-btn cb-btn-ink cb-btn-sm flex-1">{course.isFinished ? "Revoir" : "Continuer le cours"}</Link>
              <Link to={`/formations/${course.id}`} className="cb-btn cb-btn-sm">Détails</Link>
            </div>
          </CourseTile>
        </Land>
      ))}
    </div>
  );
}

/* ── Mes cours (modules) ───────────────────────────────────────────────── */
export function CoursView({ data }) {
  if (!data.followed.length) return <NoFormation />;
  return (
    <div className="grid gap-4">
      {data.followed.map((course, i) => (
        <Pane key={course.id} i={i} label={course.title}>
          <PaneHead title={course.title} sub={`${course.instructor} · ${course.percent}% terminé`} action={<Link to={course.resumeUrl} className="cb-btn cb-btn-ink cb-btn-sm">{course.isFinished ? "Revoir" : "Continuer le cours"}</Link>} />
          <ul className="grid gap-2.5 md:grid-cols-2">
            {course.modules.map((module) => {
              const done = module.chapters.filter((chapter) => course.completedIds.has(chapter.id)).length;
              const pct = module.chapters.length ? Math.round((done / module.chapters.length) * 100) : 0;
              const next = module.chapters.find((chapter) => !course.completedIds.has(chapter.id)) || module.chapters[0];
              return (
                <li key={module.id} className="cb-well grid gap-2 rounded-[16px] p-3.5">
                  <div className="flex items-center justify-between gap-2"><b className="truncate text-[13.5px]">{module.title}</b><span className="cb-faint text-xs">{done}/{module.chapters.length}</span></div>
                  <ProgressBar value={pct} />
                  {next && <Link to={`/course/${course.id}?chapter=${next.id}`} className="cb-muted text-[12.5px] font-semibold underline underline-offset-[3px]">{pct === 100 ? "Revoir le module" : "Ouvrir le module"}</Link>}
                </li>
              );
            })}
          </ul>
        </Pane>
      ))}
    </div>
  );
}

function NoFormation() {
  return <Pane><EmptyState icon={BookOpen} title="Aucun cours suivi" text="Commence une formation pour voir ses modules et ta progression ici." action={<Link to="/formations" className="cb-btn cb-btn-ink cb-btn-sm">Explorer les formations</Link>} /></Pane>;
}

/* ── Mes leçons ────────────────────────────────────────────────────────── */
export function LeconsView({ data }) {
  const [filter, setFilter] = useState("all");
  if (!data.followed.length) return <NoFormation />;
  return (
    <div className="grid gap-4">
      <div className="cb-well inline-flex w-fit rounded-full p-1" role="tablist" aria-label="Filtrer les leçons">
        {[["all", "Toutes"], ["todo", "À faire"], ["done", "Terminées"]].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold ${filter === id ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "cb-muted"}`}>{label}</button>
        ))}
      </div>
      {data.followed.map((course, i) => {
        const lessons = course.chapters.filter((chapter) => filter === "all" || (filter === "done") === course.completedIds.has(chapter.id));
        if (!lessons.length) return null;
        return (
          <Pane key={course.id} i={i} label={course.title}>
            <PaneHead title={course.title} sub={`${course.completed}/${course.chapters.length} leçons terminées`} />
            <ul className="grid gap-1">
              {lessons.map((chapter) => {
                const done = course.completedIds.has(chapter.id);
                return (
                  <li key={chapter.id}>
                    <Link to={`/course/${course.id}?chapter=${chapter.id}`} className="cb-row flex items-center gap-3 rounded-[14px] p-2.5">
                      <span className="grid h-8 w-8 flex-none place-items-center rounded-full" style={{ background: done ? "var(--cb-up-soft)" : "var(--cb-well)", color: done ? "var(--cb-up)" : "var(--cb-faint)" }}>
                        {done ? <CheckCircle2 size={17} aria-label="terminée" /> : <PlayCircle size={17} aria-label="à faire" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{chapter.title}</span>
                      {course.lastViewed?.id === chapter.id && <span className="cb-delta">Dernière consultée</span>}
                      <ChevronRight size={16} className="cb-faint" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Pane>
        );
      })}
    </div>
  );
}

/* ── Mes devoirs ───────────────────────────────────────────────────────── */
export function DevoirsView() {
  return (
    <Pane>
      <PaneHead title="Mes devoirs" sub="Les travaux à rendre demandés par tes formateurs." />
      <EmptyState icon={FileText} title="Aucun devoir à rendre" text="Aucun devoir n'a été publié pour tes formations. Dès qu'un formateur en publiera un, il apparaîtra ici avec sa date limite." action={<Link to="/dashboard/student/quiz" className="cb-btn cb-btn-sm">Voir mes quiz</Link>} />
    </Pane>
  );
}

/* ── Mes quiz ──────────────────────────────────────────────────────────── */
export function QuizView({ data }) {
  const best = data.quizResults.length ? Math.max(...data.quizResults.map((r) => Number(r.score) || 0)) : null;
  const average = data.quizResults.length ? Math.round(data.quizResults.reduce((s, r) => s + (Number(r.score) || 0), 0) / data.quizResults.length) : null;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Pane i={0}>
        <PaneHead title="Mes résultats" sub={best === null ? "Aucun quiz passé pour le moment." : `${plural(data.quizResults.length, "quiz passé", "quiz passés")} · meilleur score ${best}% · moyenne ${average}%`} />
        {data.quizResults.length ? (
          <ul className="grid gap-2">
            {data.quizResults.map((result) => (
              <li key={`${result.quizId}-${result.date}`} className="cb-well grid gap-2 rounded-[16px] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="min-w-0 truncate text-[14px]">{result.quizTitle || result.courseTitle}</b>
                  <span className="text-[13px] font-bold">{result.score}%</span>
                </div>
                <ProgressBar value={Number(result.score) || 0} tone={Number(result.score) >= 70 ? "var(--cb-up)" : "var(--cb-down)"} />
                <small className="cb-faint text-xs">{result.courseTitle} · {result.correct}/{result.total} bonnes réponses · {fmtDate(result.date)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={ClipboardCheck} title="Aucun résultat" text="Passe le quiz d'une de tes formations : ton score sera enregistré ici." />
        )}
      </Pane>
      <Pane i={1}>
        <PaneHead title="Quiz à passer" sub="Quiz finaux de tes formations en cours." />
        <Deadlines data={data} limit={10} />
      </Pane>
    </div>
  );
}

/* ── Mon calendrier ────────────────────────────────────────────────────── */
export function CalendrierView({ data }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [selected, setSelected] = useState(dayKey());
  const { activity, quizResults } = data;

  const byDay = useMemo(() => {
    const map = {};
    const slot = (key) => (map[key] ||= { lessons: [], minutes: 0, quizzes: [] });
    activity.completions.forEach((item) => slot(dayKey(item.date)).lessons.push(item));
    Object.entries(activity.minutes).forEach(([key, value]) => { slot(key).minutes = Math.round(value); });
    quizResults.forEach((item) => slot(dayKey(item.date)).quizzes.push(item));
    return map;
  }, [activity, quizResults]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const keyOf = (d) => `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const level = (entry) => {
    if (!entry) return 0;
    const score = entry.lessons.length * 2 + entry.quizzes.length * 2 + (entry.minutes > 0 ? 1 : 0) + Math.floor(entry.minutes / 20);
    return Math.min(4, Math.max(entry.lessons.length + entry.quizzes.length + entry.minutes > 0 ? 1 : 0, Math.ceil(score / 2)));
  };
  const detail = byDay[selected];
  const courseTitle = (id) => data.catalog.find((course) => course.id === id)?.title || id;
  const chapterTitle = (courseId, chapterId) => data.catalog.find((c) => c.id === courseId)?.modules.flatMap((m) => m.chapters).find((ch) => ch.id === chapterId)?.title || chapterId;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Pane i={0}>
        <PaneHead
          title={`${MONTHS_FR[month][0].toUpperCase()}${MONTHS_FR[month].slice(1)} ${year}`}
          sub="Les jours colorés sont ceux où tu as étudié."
          action={
            <div className="flex gap-1.5">
              <button type="button" className="cb-btn cb-btn-sm" aria-label="Mois précédent" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeft size={16} /></button>
              <button type="button" className="cb-btn cb-btn-sm" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); setSelected(dayKey()); }}>Aujourd'hui</button>
              <button type="button" className="cb-btn cb-btn-sm" aria-label="Mois suivant" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRight size={16} /></button>
            </div>
          }
        />
        <div className="grid grid-cols-7 gap-1.5 text-center" role="grid" aria-label="Calendrier d'activité">
          {DAYS_SHORT.map((d) => <span key={d} className="cb-faint pb-1 text-[11.5px] font-semibold uppercase">{d}</span>)}
          {cells.map((day, index) => {
            if (!day) return <span key={`e${index}`} />;
            const key = keyOf(day);
            const lvl = level(byDay[key]);
            const isToday = key === dayKey();
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                aria-pressed={selected === key}
                aria-label={`${day} ${MONTHS_FR[month]}${lvl ? ", activité" : ""}`}
                className="grid aspect-square place-items-center rounded-[12px] text-[13px] font-semibold"
                style={{
                  background: `var(--cb-heat-${lvl})`,
                  color: lvl >= 4 ? "var(--cb-bg)" : "var(--cb-text)",
                  boxShadow: selected === key ? "0 0 0 2px var(--cb-text)" : isToday ? "0 0 0 1.5px var(--cb-primary)" : "none",
                }}
              >
                {day}
              </button>
            );
          })}
        </div>
      </Pane>
      <div className="grid content-start gap-4">
        <Pane i={1}>
          <PaneHead title={fmtDate(`${selected}T12:00:00`)} sub="Détail de la journée" />
          {detail ? (
            <ul className="grid gap-2 text-[13.5px]">
              {detail.minutes > 0 && <li className="flex items-center gap-2"><Clock3 size={16} aria-hidden="true" /> {detail.minutes} min d'étude</li>}
              {detail.lessons.map((item) => <li key={`${item.courseId}-${item.chapterId}`} className="flex items-start gap-2"><CheckCircle2 size={16} className="mt-0.5 flex-none" aria-hidden="true" /> <span>{chapterTitle(item.courseId, item.chapterId)} <small className="cb-faint">· {courseTitle(item.courseId)}</small></span></li>)}
              {detail.quizzes.map((item) => <li key={`${item.quizId}-${item.date}`} className="flex items-center gap-2"><ClipboardCheck size={16} aria-hidden="true" /> {item.quizTitle || item.courseTitle} — {item.score}%</li>)}
            </ul>
          ) : (
            <p className="cb-muted text-[13.5px]">Aucune activité enregistrée ce jour-là.</p>
          )}
        </Pane>
        <Pane i={2}>
          <PaneHead title="Prochaines échéances" />
          <Deadlines data={data} />
        </Pane>
      </div>
    </div>
  );
}

/* ── Mes certificats ───────────────────────────────────────────────────── */
export function CertificatsView({ data }) {
  return (
    <div className="grid gap-4">
      <Pane i={0}>
        <PaneHead title="Certificats obtenus" sub={plural(data.certificates.length, "certificat", "certificats")} />
        {data.certificates.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.certificates.map((item) => (
              <article key={item.id} className="cb-tile cb-mint grid gap-2 p-4">
                <Award size={22} aria-hidden="true" />
                <h3 className="text-[15px] font-semibold leading-snug">{item.courseName}</h3>
                <p className="cb-muted text-[12.5px]">Obtenu le {fmtDate(item.completionDate)}{item.score != null ? ` · score ${item.score}%` : ""}</p>
                <Link to={`/certificats/${item.courseId}`} className="cb-btn cb-btn-ink cb-btn-sm mt-1">Voir le certificat</Link>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState icon={Award} title="Pas encore de certificat" text="Termine une formation et réussis ses quiz pour obtenir ton certificat." />
        )}
      </Pane>
      {data.inProgress.length > 0 && (
        <Pane i={1}>
          <PaneHead title="En route vers le certificat" sub="Ta progression dans les formations en cours." />
          <ul className="grid gap-3">
            {data.inProgress.map((course) => (
              <li key={course.id} className="grid gap-1.5">
                <div className="flex justify-between gap-2 text-[13.5px]"><b className="truncate">{course.title}</b><span>{course.percent}%</span></div>
                <ProgressBar value={course.percent} />
              </li>
            ))}
          </ul>
        </Pane>
      )}
    </div>
  );
}

/* ── Mes favoris ───────────────────────────────────────────────────────── */
export function FavorisView({ data }) {
  if (!data.favorites.length) {
    return <Pane><EmptyState icon={Heart} title="Aucun favori" text="Ajoute une formation en favori depuis le catalogue pour la retrouver ici." action={<Link to="/formations" className="cb-btn cb-btn-ink cb-btn-sm">Explorer les formations</Link>} /></Pane>;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {data.favorites.map((course, i) => (
        <Land key={course.id} as="div" i={i}>
          <CourseTile course={course}>
            <div className="flex gap-2">
              <Link to={`/formations/${course.id}`} className="cb-btn cb-btn-ink cb-btn-sm flex-1">Découvrir</Link>
              <button type="button" className="cb-btn cb-btn-sm" onClick={() => data.toggleFavorite(course.id)} aria-label={`Retirer ${course.title} des favoris`}><Trash2 size={15} aria-hidden="true" /></button>
            </div>
          </CourseTile>
        </Land>
      ))}
    </div>
  );
}

/* ── Assistance ────────────────────────────────────────────────────────── */
const FAQ = [
  ["Comment reprendre ma formation là où je me suis arrêté ?", "Depuis la vue d'ensemble, clique sur « Continuer le cours » : la dernière leçon consultée s'ouvre directement."],
  ["Comment obtenir mon certificat ?", "Termine toutes les leçons de la formation et réussis ses quiz selon les conditions définies par l'administration. Le certificat apparaît ensuite dans « Mes certificats »."],
  ["Où sont enregistrés mon temps d'étude et mes jours actifs ?", "Ils sont enregistrés dans ce navigateur pendant que tu suis une leçon. Ils ne sont pas synchronisés entre plusieurs appareils."],
  ["Comment modifier mon profil ?", "Ouvre « Paramètres », puis « Modifier mon profil » pour changer ton nom, ta photo et tes coordonnées."],
];

export function AssistanceView() {
  const { supportEmail } = getSiteSettings();
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Pane i={0}>
        <PaneHead title="Questions fréquentes" />
        <div className="grid gap-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="cb-well group rounded-[16px] p-3.5">
              <summary className="cursor-pointer list-none text-[14px] font-semibold">{q}</summary>
              <p className="cb-muted mt-2 text-[13.5px]">{a}</p>
            </details>
          ))}
        </div>
      </Pane>
      <Pane i={1} className="cb-callout !shadow-none">
        <LifeBuoy size={26} aria-hidden="true" />
        <h2 className="mt-3 text-[18px] font-semibold">Besoin d'aide ?</h2>
        <p className="mt-1 text-[13.5px] opacity-80">Écris à l'équipe Zion Académie, elle te répond par e-mail.</p>
        <a href={`mailto:${supportEmail}?subject=${encodeURIComponent("Assistance — espace étudiant")}`} className="cb-btn mt-4 !bg-white !text-[#14202a]"><Mail size={16} aria-hidden="true" /> {supportEmail}</a>
        <Link to="/#contact" className="mt-3 inline-block text-[13px] font-semibold underline underline-offset-[3px]">Ou utilise le formulaire de contact</Link>
      </Pane>
    </div>
  );
}

