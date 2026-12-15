import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  BookOpen,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  LifeBuoy,
  Mail,
  Search,
  Users,
} from "lucide-react";
import { getSiteSettings } from "../../../utils/adminSettings.js";
import { Avatar, EmptyState, KpiTile, MiniBars, MiniRing, Pane, PaneHead, ProgressBar } from "../student/ui.jsx";

const fmtDate = (value) => (value ? new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "—");
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const pct = (value) => (value === null || value === undefined ? "—" : `${value} %`);
const tone = (score) => (score >= 70 ? "var(--cb-up)" : "var(--cb-down)");

function ErrorNotice({ data }) {
  if (!data.error) return null;
  return (
    <div role="alert" className="cb-well mb-4 flex items-start gap-3 rounded-[16px] p-3.5 text-[13.5px]">
      <AlertCircle size={18} className="mt-0.5 flex-none text-[var(--cb-down)]" aria-hidden="true" />
      <span>
        Les données de la plateforme n'ont pas pu être chargées ({data.error}). Vérifie que le serveur est démarré.{" "}
        <button type="button" className="font-semibold underline" onClick={data.refresh}>Réessayer</button>
      </span>
    </div>
  );
}

function CourseThumb({ course }) {
  return course.image ? (
    <img src={course.image} alt="" className="h-full w-full object-cover" loading="lazy" />
  ) : (
    <span className="cb-well grid h-full w-full place-items-center"><GraduationCap size={26} className="cb-faint" aria-hidden="true" /></span>
  );
}

/* ── Vue d'ensemble ────────────────────────────────────────────────────── */
export function OverviewView({ data }) {
  const { courses, students, activity, toFollow } = data;
  return (
    <div className="grid gap-4">
      <ErrorNotice data={data} />
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <KpiTile i={0} tone="sky" label="Mes cours" value={courses.length} caption={courses.length ? `${courses.filter((c) => c.published).length} publié${courses.filter((c) => c.published).length > 1 ? "s" : ""}` : "Aucun cours rattaché"}>
          <MiniBars values={courses.length ? courses.map((c) => c.students * 10 + 5) : [0]} delay={0.5} />
        </KpiTile>
        <KpiTile i={1} tone="mint" label="Étudiants" value={students.length} caption={students.length ? "inscrits ou actifs" : "Aucun pour l'instant"}>
          <MiniRing share={students.length ? Math.min(1, data.completedCount / students.length) : 0} delay={0.6} />
        </KpiTile>
        <KpiTile i={2} tone="lemon" label="Progression moyenne" value={data.progressAvg ?? 0} format={data.progressAvg === null ? () => "—" : (n) => `${Math.round(n)} %`} caption={data.progressAvg === null ? "Aucune inscription" : "sur les inscriptions"}>
          <MiniRing share={(data.progressAvg || 0) / 100} delay={0.7} />
        </KpiTile>
        <KpiTile i={3} tone="coral" label="Score moyen aux quiz" value={data.scoreAvg ?? 0} format={data.scoreAvg === null ? () => "—" : (n) => `${Math.round(n)} %`} caption={data.scoreAvg === null ? "Aucun quiz passé" : plural(data.quizResults.length, "quiz passé", "quiz passés")}>
          <MiniRing share={(data.scoreAvg || 0) / 100} delay={0.8} />
        </KpiTile>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Pane i={0}>
          <PaneHead title="Activité récente" sub="Inscriptions et quiz passés par tes étudiants." />
          {activity.length ? (
            <ul className="grid gap-2">
              {activity.slice(0, 8).map((item) => (
                <li key={item.id} className="cb-row flex items-start gap-3 rounded-[14px] p-2.5">
                  <span className="cb-well grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--cb-primary)]">
                    {item.kind === "quiz" ? <ClipboardCheck size={16} aria-hidden="true" /> : <Users size={16} aria-hidden="true" />}
                  </span>
                  <span className="min-w-0"><span className="block text-[13.5px]">{item.text}</span><small className="cb-faint text-xs">{fmtDate(item.date)}</small></span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Users} title="Aucune activité" text="Les inscriptions et les résultats de quiz de tes étudiants apparaîtront ici." />
          )}
        </Pane>

        <div className="grid content-start gap-4">
          <Pane i={1}>
            <PaneHead title="Mes cours" action={<Link to="/dashboard/teacher/cours" className="text-[12.5px] font-semibold text-[var(--cb-primary-ink)] hover:underline">Tout voir</Link>} />
            {courses.length ? (
              <ul className="grid gap-2">
                {courses.slice(0, 5).map((course) => (
                  <li key={course.key} className="cb-well flex items-center justify-between gap-3 rounded-[14px] p-3">
                    <b className="min-w-0 truncate text-[13.5px]">{course.title}</b>
                    <span className="cb-muted flex-none text-[12.5px]">{plural(course.students, "étudiant", "étudiants")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cb-muted text-[13.5px]">Aucun cours n'est encore rattaché à ton compte.</p>
            )}
          </Pane>
          <Pane i={2}>
            <PaneHead title="À relancer" sub="Inscrits depuis plus de 7 jours, moins de 25 % de progression." />
            {toFollow.length ? (
              <ul className="grid gap-2">
                {toFollow.slice(0, 5).map((item) => (
                  <li key={item.id} className="cb-well flex items-center gap-3 rounded-[14px] p-3">
                    <Avatar name={item.name} size={32} />
                    <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{item.name}</b><small className="cb-faint block truncate text-xs">{item.title} · {item.progress} %</small></span>
                    <a href={`mailto:${item.email}`} className="cb-btn cb-btn-sm !h-8 !w-8 !p-0" aria-label={`Écrire à ${item.name}`}><Mail size={14} aria-hidden="true" /></a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cb-muted text-[13.5px]">Personne à relancer pour le moment.</p>
            )}
          </Pane>
        </div>
      </div>
    </div>
  );
}

/* ── Mes cours ─────────────────────────────────────────────────────────── */
export function CoursView({ data }) {
  const { courses, catalog } = data;
  return (
    <div className="grid gap-4">
      <ErrorNotice data={data} />
      {courses.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <article key={course.key} className="cb-pane grid min-w-0 grid-rows-[auto_1fr] overflow-hidden !rounded-[20px]">
              <div className="relative aspect-[16/8] overflow-hidden">
                <CourseThumb course={course} />
                <span className="absolute left-3 top-3 rounded-full bg-[var(--cb-glass-3)] px-2.5 py-1 text-[11.5px] font-semibold">{course.category}</span>
                <span className="absolute right-3 top-3 rounded-full bg-[var(--cb-glass-3)] px-2.5 py-1 text-[11.5px] font-semibold">{course.published ? "Publié" : "Brouillon"}</span>
              </div>
              <div className="grid content-start gap-3 p-4">
                <div className="min-w-0">
                  <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{course.title}</h3>
                  <p className="cb-muted mt-0.5 text-[12.5px]">{course.level}{course.chapters !== null ? ` · ${plural(course.chapters, "leçon", "leçons")}` : ""}{course.questions ? ` · ${plural(course.questions, "question", "questions")}` : ""}</p>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {[["Étudiants", course.students], ["Progression", pct(course.progress)], ["Score quiz", pct(course.quizAvg)]].map(([label, value]) => (
                    <div key={label} className="cb-well rounded-[12px] px-1 py-2"><dd className="text-[15px] font-semibold">{value}</dd><dt className="cb-faint text-[11px]">{label}</dt></div>
                  ))}
                </dl>
                {course.url && <Link to={course.url} className="cb-btn cb-btn-sm justify-self-start"><ExternalLink size={14} aria-hidden="true" /> Voir la formation</Link>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Pane i={0}>
          <EmptyState icon={BookOpen} title="Aucun cours rattaché à ton compte" text="L'administrateur peut te confier des formations : elles apparaîtront ici avec leurs statistiques. En attendant, voici le catalogue de la plateforme." />
        </Pane>
      )}
      {!courses.length && (
        <Pane i={1}>
          <PaneHead title="Catalogue de la plateforme" sub={plural(catalog.length, "formation", "formations")} />
          <ul className="grid gap-2 sm:grid-cols-2">
            {catalog.map((course) => (
              <li key={course.id} className="cb-well flex items-center gap-3 rounded-[14px] p-2.5">
                <span className="h-12 w-16 flex-none overflow-hidden rounded-[10px]"><img src={course.image} alt="" className="h-full w-full object-cover" loading="lazy" /></span>
                <span className="min-w-0"><b className="block truncate text-[13.5px]">{course.title}</b><small className="cb-faint block truncate text-xs">{course.category} · {course.instructor}</small></span>
              </li>
            ))}
          </ul>
        </Pane>
      )}
    </div>
  );
}

/* ── Mes étudiants ─────────────────────────────────────────────────────── */
export function StudentsView({ data }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? data.students.filter((s) => `${s.name} ${s.email}`.toLowerCase().includes(term)) : data.students;
  }, [q, data.students]);

  return (
    <div className="grid gap-4">
      <ErrorNotice data={data} />
      <Pane i={0}>
        <PaneHead title="Mes étudiants" sub={plural(data.students.length, "étudiant", "étudiants")} />
        {data.students.length > 0 && (
          <div className="relative mb-4 max-w-sm">
            <Search size={16} className="cb-faint pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un étudiant…" aria-label="Rechercher un étudiant" className="cb-input !h-11 !rounded-full !pl-10" />
          </div>
        )}
        {list.length ? (
          <ul className="grid gap-2.5">
            {list.map((student) => (
              <li key={student.id} className="cb-well grid gap-3 rounded-[16px] p-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={student.name} size={40} />
                  <span className="min-w-0 flex-1"><b className="block truncate text-[14.5px]">{student.name}</b><small className="cb-faint block truncate text-xs">{student.email} · dernière activité le {fmtDate(student.last)}</small></span>
                  <span className="cb-muted text-[12.5px]">Quiz : <b className="text-[var(--cb-text)]">{pct(student.quizAvg)}</b></span>
                  <a href={`mailto:${student.email}`} className="cb-btn cb-btn-sm"><Mail size={14} aria-hidden="true" /> Écrire</a>
                </div>
                {student.enrollments.length > 0 && (
                  <ul className="grid gap-2">
                    {student.enrollments.map((enrollment) => (
                      <li key={enrollment.title} className="grid gap-1">
                        <div className="flex justify-between gap-2 text-[12.5px]"><span className="truncate">{enrollment.title}</span><b>{enrollment.completed ? "Terminé" : `${enrollment.progress} %`}</b></div>
                        <ProgressBar value={enrollment.completed ? 100 : enrollment.progress} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Users} title={q ? "Aucun résultat" : "Aucun étudiant"} text={q ? `Aucun étudiant ne correspond à « ${q.trim()} ».` : "Les étudiants inscrits à tes cours, ou ayant passé leurs quiz, apparaîtront ici."} />
        )}
      </Pane>
    </div>
  );
}

/* ── Quiz ──────────────────────────────────────────────────────────────── */
export function QuizView({ data }) {
  const withQuiz = data.courses.filter((course) => course.quizCount > 0);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Pane i={0}>
        <PaneHead title="Résultats par cours" sub="Score moyen et taux de réussite (70 % et plus)." />
        {withQuiz.length ? (
          <ul className="grid gap-3">
            {withQuiz.map((course) => (
              <li key={course.key} className="cb-well grid gap-2 rounded-[16px] p-3.5">
                <div className="flex items-center justify-between gap-2"><b className="min-w-0 truncate text-[14px]">{course.title}</b><span className="text-[13px] font-bold">{course.quizAvg} %</span></div>
                <ProgressBar value={course.quizAvg} tone={tone(course.quizAvg)} />
                <small className="cb-faint text-xs">{plural(course.quizCount, "passage", "passages")} · {course.passRate} % de réussite</small>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={ClipboardCheck} title="Aucun quiz passé" text="Dès qu'un étudiant passera le quiz d'un de tes cours, les résultats s'afficheront ici." />
        )}
      </Pane>
      <Pane i={1}>
        <PaneHead title="Derniers résultats" />
        {data.quizResults.length ? (
          <ul className="grid gap-2">
            {data.quizResults.slice(0, 15).map((result) => (
              <li key={`${result.studentId}-${result.courseId}-${result.date}`} className="cb-row flex items-center gap-3 rounded-[14px] p-2.5">
                <Avatar name={result.studentName} size={34} />
                <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{result.studentName}</b><small className="cb-faint block truncate text-xs">{result.quizTitle || result.courseTitle} · {result.correct}/{result.total} · {fmtDate(result.date)}</small></span>
                <b className="text-[13.5px]" style={{ color: tone(result.score) }}>{result.score} %</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cb-muted text-[13.5px]">Aucun résultat pour le moment.</p>
        )}
      </Pane>
    </div>
  );
}

/* ── Assistance ────────────────────────────────────────────────────────── */
const FAQ = [
  ["Comment un cours est-il rattaché à mon compte ?", "L'administrateur te confie des formations : celles dont tu es le formateur, ou celles qui sont liées à ton compte, apparaissent dans « Mes cours »."],
  ["Pourquoi un étudiant n'apparaît-il pas ?", "Un étudiant apparaît lorsqu'il est inscrit à l'un de tes cours en base, ou lorsqu'il a passé le quiz d'un de tes cours."],
  ["D'où viennent les scores ?", "Les scores sont ceux enregistrés par les étudiants à la fin de leurs quiz. Un score de 70 % ou plus compte comme une réussite."],
];

export function AssistanceView() {
  const { supportEmail } = getSiteSettings();
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Pane i={0}>
        <PaneHead title="Questions fréquentes" />
        <div className="grid gap-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="cb-well rounded-[16px] p-3.5">
              <summary className="cursor-pointer list-none text-[14px] font-semibold">{q}</summary>
              <p className="cb-muted mt-2 text-[13.5px]">{a}</p>
            </details>
          ))}
        </div>
      </Pane>
      <Pane i={1} className="cb-callout !shadow-none">
        <LifeBuoy size={26} aria-hidden="true" />
        <h2 className="mt-3 text-[18px] font-semibold">Besoin d'aide ?</h2>
        <p className="mt-1 text-[13.5px] opacity-80">Écris à l'administration, elle te répond par e-mail.</p>
        <a href={`mailto:${supportEmail}?subject=${encodeURIComponent("Assistance — espace enseignant")}`} className="cb-btn mt-4 !bg-white !text-[#14202a]"><Mail size={16} aria-hidden="true" /> {supportEmail}</a>
      </Pane>
    </div>
  );
}
