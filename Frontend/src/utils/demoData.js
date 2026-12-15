import { getCatalogCourses } from "../data/courses.js";
import { getCertificateSettings } from "./adminSettings.js";
import { getActiveCertificateTemplate } from "./certificateTemplates.js";
import { dayKey } from "./storage.js";

/**
 * Données de démonstration de l'espace étudiant (stockées uniquement dans ce navigateur).
 * Avant de charger, on sauvegarde l'état des clés touchées ; « retirer » le rétablit à l'identique.
 */
const AFFECTED_KEYS = [
  "learnspace-progress",
  "learnspace-last-chapter",
  "learnspace-visited-chapters",
  "learnspace-enrollments",
  "learnspace-quiz-results",
  "learnspace-favorites",
  "learnspace-activity",
  "learnspace-issued-certificates",
];
const BACKUP_KEY = "learnspace-demo-backup";

export const isDemoLoaded = () => localStorage.getItem(BACKUP_KEY) !== null;

const daysAgo = (n, hour = 18) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 10, 0, 0);
  return d.toISOString();
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};

export function loadDemoData(user) {
  if (isDemoLoaded()) return false;
  const email = String(user?.email || "").trim().toLowerCase();
  const name = user?.name || "Étudiant";
  const catalog = getCatalogCourses();
  if (!email || catalog.length < 3) return false;

  const backup = {};
  AFFECTED_KEYS.forEach((key) => { backup[key] = localStorage.getItem(key); });
  localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));

  // 4 formations : terminée, bien avancée, débutée, tout juste inscrite.
  const plan = [
    { course: catalog[0], share: 1, enrolled: 26, score: 92 },
    { course: catalog[1], share: 0.66, enrolled: 18, score: 78 },
    { course: catalog[2], share: 0.33, enrolled: 9, score: null },
    { course: catalog[3] || catalog[0], share: 0, enrolled: 2, score: null },
  ].filter((item, index, all) => all.findIndex((other) => other.course.id === item.course.id) === index);

  const progress = read("learnspace-progress", {});
  const lastChapter = read("learnspace-last-chapter", {});
  const visited = read("learnspace-visited-chapters", {});
  const enrollments = read("learnspace-enrollments", []);
  const quizResults = read("learnspace-quiz-results", []);
  const completions = [];
  const certificates = read("learnspace-issued-certificates", []);

  plan.forEach(({ course, share, enrolled, score }) => {
    const chapters = course.modules.flatMap((module) => module.chapters);
    const doneCount = Math.min(chapters.length, Math.round(chapters.length * share));
    const done = chapters.slice(0, doneCount);
    if (done.length) {
      progress[course.id] = done.map((chapter) => chapter.id);
      visited[course.id] = done.map((chapter) => chapter.id);
      done.forEach((chapter, index) => {
        completions.push({ courseId: course.id, chapterId: chapter.id, date: daysAgo(Math.max(0, enrolled - 1 - Math.round((index / chapters.length) * (enrolled - 1))), 17) });
      });
    }
    const next = chapters[doneCount] || chapters[chapters.length - 1];
    if (next) lastChapter[course.id] = next.id;
    if (!enrollments.some((item) => item.courseId === course.id && String(item.email).toLowerCase() === email)) {
      enrollments.unshift({ courseId: course.id, email, studentName: name, enrolledAt: daysAgo(enrolled, 9) });
    }
    if (score !== null) {
      const total = Array.isArray(course.quiz) && course.quiz.length ? course.quiz.length : 4;
      const correct = Math.round((score / 100) * total);
      quizResults.unshift({
        courseId: course.id,
        courseTitle: course.title,
        quizId: `${course.id}-final-quiz`,
        quizTitle: `Quiz final — ${course.title}`,
        moduleId: null,
        moduleTitle: null,
        score,
        correct,
        incorrect: total - correct,
        total,
        date: daysAgo(share === 1 ? 3 : 1, 20),
      });
    }
    if (share === 1 && !certificates.some((item) => item.courseId === course.id && item.ownerEmail === email)) {
      certificates.unshift({
        id: `LS-DEMO-${course.id.slice(0, 6).toUpperCase()}`,
        status: "valid",
        ownerEmail: email,
        studentName: name,
        courseId: course.id,
        courseName: course.title,
        instructorName: course.instructor || "",
        duration: course.duration || "",
        score,
        completionDate: daysAgo(3, 20),
        template: structuredClone(getActiveCertificateTemplate()),
        settings: structuredClone(getCertificateSettings()),
      });
    }
  });

  // Études des 14 derniers jours (minutes par jour).
  const minutes = {};
  const pattern = [35, 0, 50, 25, 0, 65, 40, 20, 0, 55, 30, 45, 15, 40];
  pattern.forEach((value, index) => { if (value) minutes[dayKey(daysAgo(index))] = value; });

  write("learnspace-progress", progress);
  write("learnspace-last-chapter", lastChapter);
  write("learnspace-visited-chapters", visited);
  write("learnspace-enrollments", enrollments);
  write("learnspace-quiz-results", quizResults);
  write("learnspace-issued-certificates", certificates);
  write("learnspace-activity", { completions, minutes });
  write("learnspace-favorites", [...new Set([...read("learnspace-favorites", []).map(String), ...catalog.slice(4, 6).map((course) => course.id)])]);
  return true;
}

export function clearDemoData() {
  const raw = localStorage.getItem(BACKUP_KEY);
  if (raw === null) return false;
  let backup = {};
  try { backup = JSON.parse(raw) || {}; } catch { /* sauvegarde illisible : on retire simplement les clés */ }
  AFFECTED_KEYS.forEach((key) => {
    if (typeof backup[key] === "string") localStorage.setItem(key, backup[key]);
    else localStorage.removeItem(key);
  });
  localStorage.removeItem(BACKUP_KEY);
  return true;
}
