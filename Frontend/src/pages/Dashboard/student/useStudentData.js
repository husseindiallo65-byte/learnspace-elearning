import { useCallback, useEffect, useMemo, useState } from "react";
import { listNotificationsApi, markNotificationsReadApi } from "../../../utils/apiLive.js";
import { useAuth } from "../../../auth/AuthContext.jsx";
import { getCatalogCourses } from "../../../data/courses.js";
import {
  dayKey,
  getActivity,
  getEnrollments,
  getFavorites,
  getLastChapter,
  getProfile,
  getProgress,
  getQuizResults,
  getResumeChapter,
  saveFavorites,
} from "../../../utils/storage.js";
import { getIssuedCertificates } from "../../../utils/certificateTemplates.js";
import { getEnrollmentsApi, getFavoritesApi, getQuizResultsApi, toggleFavoriteApi } from "../../../utils/apiCourses.js";
import courseReact from "../../../assets/course-react.webp";
import courseDesign from "../../../assets/course-design.webp";
import courseMarketing from "../../../assets/course-marketing.webp";
import courseOffice from "../../../assets/course-office.webp";
import entrepreneuriatImg from "../../../assets/Entrepreneuriat & Business.jpg";
import heroImage from "../../../assets/hero-bg.jpg";

const IMAGES_BY_ID = {
  "react-debutant": courseReact,
  "design-graphique": courseDesign,
  "marketing-digital": courseMarketing,
  bureautique: courseOffice,
  "entrepreneuriat-business": entrepreneuriatImg,
  "html-css": courseReact,
  "javascript-debutant": courseReact,
};
const IMAGES_BY_CATEGORY = {
  "Développement web": courseReact,
  "Design graphique": courseDesign,
  "Marketing digital": courseMarketing,
  Bureautique: courseOffice,
};

export const courseImage = (course) => IMAGES_BY_ID[course.id] || IMAGES_BY_CATEGORY[course.category] || heroImage;

const READ_KEY = "learnspace-notifications-read";
const lower = (value) => String(value || "").trim().toLowerCase();

function readSet(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set(Array.isArray(value) ? value : []);
  } catch {
    return new Set();
  }
}

/** Dernière date (ISO) à laquelle une liste d'événements est la plus récente. */
const byDateDesc = (a, b) => new Date(b.date) - new Date(a.date);

/**
 * Toutes les données de l'étudiant connecté, issues des sources réelles du projet :
 * stockage local de l'application (progression, dernier chapitre, inscriptions, certificats),
 * catalogue des formations et API backend (inscriptions, résultats de quiz, favoris).
 */
export default function useStudentData() {
  const { user } = useAuth();
  const [version, setVersion] = useState(0);
  const [api, setApi] = useState({ enrollments: [], quizResults: [], favorites: [], serverNotifications: [], loaded: false });
  const [readIds, setReadIds] = useState(() => readSet(READ_KEY));

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getEnrollmentsApi(), getQuizResultsApi(), getFavoritesApi(), listNotificationsApi()]).then(([enr, quiz, fav, notif]) => {
      if (cancelled) return;
      setApi({
        enrollments: enr.status === "fulfilled" ? enr.value?.enrollments || [] : [],
        quizResults: quiz.status === "fulfilled" && Array.isArray(quiz.value) ? quiz.value : [],
        favorites: fav.status === "fulfilled" ? fav.value?.favorites || [] : [],
        serverNotifications: notif.status === "fulfilled" ? notif.value?.notifications || [] : [],
        loaded: true,
      });
    });
    return () => { cancelled = true; };
  }, [version]);

  const data = useMemo(() => {
    const profile = getProfile();
    const emails = new Set([lower(user?.email), lower(profile.email)].filter(Boolean));
    const catalog = getCatalogCourses();
    const progress = getProgress();

    const enrolledIds = new Set([
      ...getEnrollments().filter((item) => emails.has(lower(item.email))).map((item) => item.courseId),
      ...api.enrollments.map((item) => item.course_slug).filter(Boolean),
    ]);
    const enrolledAt = {};
    getEnrollments().forEach((item) => { if (emails.has(lower(item.email))) enrolledAt[item.courseId] = item.enrolledAt; });
    api.enrollments.forEach((item) => { if (item.course_slug) enrolledAt[item.course_slug] = item.enrolled_at || enrolledAt[item.course_slug]; });

    const quizResults = [...api.quizResults, ...getQuizResults()]
      .filter((result, index, all) => all.findIndex((other) => other.date === result.date && other.quizId === result.quizId) === index)
      .sort(byDateDesc);

    const activity = getActivity();
    const completionDates = {};
    activity.completions.forEach((item) => { (completionDates[item.courseId] ||= []).push(item.date); });

    const followed = catalog
      .filter((course) => {
        const done = progress[course.id];
        return enrolledIds.has(course.id) || (Array.isArray(done) && done.length > 0) || Boolean(getLastChapter(course.id));
      })
      .map((course) => {
        const chapters = course.modules.flatMap((module) => module.chapters);
        const completedIds = new Set(Array.isArray(progress[course.id]) ? progress[course.id] : []);
        const completed = chapters.filter((chapter) => completedIds.has(chapter.id)).length;
        const percent = chapters.length ? Math.round((completed / chapters.length) * 100) : 0;
        const resume = getResumeChapter(course);
        const lastId = getLastChapter(course.id);
        const lastViewed = chapters.find((chapter) => chapter.id === lastId) || null;
        const dates = (completionDates[course.id] || []).slice().sort();
        return {
          ...course,
          image: courseImage(course),
          chapters,
          completedIds,
          completed,
          percent,
          isFinished: chapters.length > 0 && percent === 100,
          resume,
          lastViewed,
          finishedAt: percent === 100 ? dates[dates.length - 1] || null : null,
          resumeUrl: `/course/${course.id}${resume ? `?chapter=${resume.id}` : ""}`,
        };
      });

    const followedIds = new Set(followed.map((course) => course.id));
    const finished = followed.filter((course) => course.isFinished);
    const inProgress = followed.filter((course) => !course.isFinished);
    const globalProgress = followed.length ? Math.round(followed.reduce((sum, course) => sum + course.percent, 0) / followed.length) : 0;

    const certificates = getIssuedCertificates()
      .filter((item) => item.status === "valid" && emails.has(lower(item.ownerEmail)))
      .sort((a, b) => new Date(b.completionDate) - new Date(a.completionDate));

    const favoriteIds = new Set([...getFavorites(), ...api.favorites].map(String));
    const favorites = catalog.filter((course) => favoriteIds.has(String(course.id))).map((course) => ({ ...course, image: courseImage(course) }));

    const followedCategories = new Set(followed.map((course) => course.category));
    const recommended = catalog
      .filter((course) => !followedIds.has(course.id))
      .sort((a, b) => Number(followedCategories.has(b.category)) - Number(followedCategories.has(a.category)))
      .map((course) => ({ ...course, image: courseImage(course) }));

    // Quiz finaux pas encore réussis : seules « échéances » réelles de la plateforme (aucune date limite n'existe).
    const quizzesToTake = inProgress
      .filter((course) => Array.isArray(course.quiz) && course.quiz.length > 0)
      .filter((course) => !quizResults.some((result) => result.courseId === course.id));

    // Activité sur 7 jours glissants + 8 semaines.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lessonsByDay = {};
    activity.completions.forEach((item) => { const key = dayKey(item.date); lessonsByDay[key] = (lessonsByDay[key] || 0) + 1; });
    const quizByDay = {};
    quizResults.forEach((item) => { const key = dayKey(item.date); quizByDay[key] = (quizByDay[key] || 0) + 1; });
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      const key = dayKey(date);
      const lessons = lessonsByDay[key] || 0;
      const quizzes = quizByDay[key] || 0;
      const minutes = Math.round(activity.minutes[key] || 0);
      return { key, date, lessons, quizzes, minutes, active: lessons + quizzes + minutes > 0 };
    });
    const weeks = Array.from({ length: 8 }, (_, index) => {
      const end = new Date(today);
      end.setDate(today.getDate() - (7 - index) * 7 + 7);
      const start = new Date(end);
      start.setDate(end.getDate() - 6);
      let lessons = 0;
      activity.completions.forEach((item) => { const d = new Date(item.date); if (d >= start && d <= new Date(end.getTime() + 86399999)) lessons += 1; });
      return { start, end, lessons };
    });

    // Notifications : uniquement des événements réellement enregistrés (séances, rappels, replays : issus du serveur).
    const notifications = [
      ...api.serverNotifications.map((item) => ({ id: `srv-${item.id}`, kind: "live", date: item.created_at, text: item.body ? `${item.title} — ${item.body}` : item.title, to: item.link || "/dashboard/student/seances", serverRead: Boolean(item.read_at) })),
      ...certificates.map((item) => ({ id: `cert-${item.id}`, kind: "certificate", date: item.completionDate, text: `Certificat obtenu : ${item.courseName}`, to: `/certificats/${item.courseId}` })),
      ...quizResults.slice(0, 8).map((item) => ({ id: `quiz-${item.quizId}-${item.date}`, kind: "quiz", date: item.date, text: `Résultat de quiz : ${item.score}% — ${item.quizTitle || item.courseTitle}`, to: "/dashboard/student/quiz" })),
      ...finished.filter((course) => course.finishedAt).map((course) => ({ id: `done-${course.id}`, kind: "done", date: course.finishedAt, text: `Formation terminée : ${course.title}`, to: `/formations/${course.id}` })),
      ...followed.filter((course) => enrolledAt[course.id]).map((course) => ({ id: `enr-${course.id}`, kind: "enroll", date: enrolledAt[course.id], text: `Inscription confirmée : ${course.title}`, to: course.resumeUrl })),
    ].sort(byDateDesc).slice(0, 30);

    return {
      profile,
      followed,
      inProgress,
      finished,
      globalProgress,
      quizResults,
      certificates,
      favorites,
      recommended,
      quizzesToTake,
      days,
      weeks,
      activity,
      notifications,
      catalog,
      totalMinutes: Math.round(Object.values(activity.minutes).reduce((sum, value) => sum + value, 0)),
    };
  }, [user, api, version]);

  const markAllRead = useCallback(() => {
    const next = new Set([...readIds, ...data.notifications.map((item) => item.id)]);
    localStorage.setItem(READ_KEY, JSON.stringify([...next]));
    setReadIds(next);
    markNotificationsReadApi().catch(() => {});
  }, [readIds, data.notifications]);

  const toggleFavorite = useCallback((courseId) => {
    const current = getFavorites().map(String);
    const next = current.includes(String(courseId)) ? current.filter((id) => id !== String(courseId)) : [...current, String(courseId)];
    saveFavorites(next);
    toggleFavoriteApi(courseId).catch(() => {});
    setApi((state) => ({ ...state, favorites: state.favorites.filter((id) => String(id) !== String(courseId)) }));
    refresh();
  }, [refresh]);

  const allRead = new Set([...readIds, ...data.notifications.filter((item) => item.serverRead).map((item) => item.id)]);
  return { ...data, loaded: api.loaded, readIds: allRead, unread: data.notifications.filter((item) => !allRead.has(item.id)).length, markAllRead, toggleFavorite, refresh };
}
