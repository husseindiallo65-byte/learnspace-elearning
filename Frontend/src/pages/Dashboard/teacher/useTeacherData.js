import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../../auth/AuthContext.jsx";
import { getCatalogCourses } from "../../../data/courses.js";
import { getTeacherOverviewApi } from "../../../utils/apiTeacher.js";

const lower = (value) => String(value || "").trim().toLowerCase();
const avg = (values) => (values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length) : null);
const byDateDesc = (a, b) => new Date(b.date || 0) - new Date(a.date || 0);
const SEEN_KEY = "learnspace-teacher-seen";

/**
 * Données réelles de l'espace enseignant :
 * - cours rattachés à son compte en base (teacher_id) + formations du catalogue dont il est le formateur,
 * - inscrits (base de données) et résultats de quiz des étudiants pour ces cours.
 */
export default function useTeacherData() {
  const { user } = useAuth();
  const [version, setVersion] = useState(0);
  const [api, setApi] = useState({ courses: [], enrollments: [], quizResults: [], loaded: false, error: "" });
  const [seenAt, setSeenAt] = useState(() => Number(localStorage.getItem(SEEN_KEY)) || 0);

  const catalog = useMemo(() => getCatalogCourses({ includeUnpublished: true }), []);
  const mineCatalog = useMemo(
    () => catalog.filter((course) => lower(course.instructor) === lower(user?.name)),
    [catalog, user?.name]
  );
  const catalogKey = mineCatalog.map((course) => course.id).join(",");

  useEffect(() => {
    let cancelled = false;
    getTeacherOverviewApi(catalogKey ? catalogKey.split(",") : [])
      .then((data) => { if (!cancelled) setApi({ courses: data.courses || [], enrollments: data.enrollments || [], quizResults: data.quizResults || [], loaded: true, error: "" }); })
      .catch((error) => { if (!cancelled) setApi((state) => ({ ...state, loaded: true, error: error.message || "Impossible de charger les données." })); });
    return () => { cancelled = true; };
  }, [catalogKey, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const data = useMemo(() => {
    const catalogRows = mineCatalog.map((course) => ({
      key: `cat-${course.id}`,
      dbId: null,
      slugs: [course.id],
      title: course.title,
      image: course.image,
      category: course.category,
      level: course.level,
      published: course.isPublished !== false,
      chapters: course.modules.reduce((sum, module) => sum + module.chapters.length, 0),
      questions: Array.isArray(course.quiz) ? course.quiz.length : 0,
      url: `/formations/${course.id}`,
    }));
    const known = new Set(catalogRows.flatMap((row) => [lower(row.title), ...row.slugs.map(lower)]));
    const dbRows = api.courses
      .filter((course) => !known.has(lower(course.title)) && !known.has(lower(course.slug)))
      .map((course) => ({
        key: `db-${course.id}`,
        dbId: course.id,
        slugs: [course.slug, String(course.id)],
        title: course.title,
        image: /^https?:|^data:|^blob:/.test(course.image || "") ? course.image : "",
        category: course.category_name || "Formation",
        level: course.level || "—",
        published: course.published !== false,
        chapters: null,
        questions: 0,
        url: null,
      }));
    // Un cours du catalogue peut aussi exister en base : on rattache ses inscrits.
    catalogRows.forEach((row) => {
      const match = api.courses.find((course) => lower(course.title) === lower(row.title) || lower(course.slug) === lower(row.slugs[0]));
      if (match) { row.dbId = match.id; row.slugs.push(match.slug, String(match.id)); }
    });

    const courses = [...catalogRows, ...dbRows].map((row) => {
      const enrolled = api.enrollments.filter((item) => row.dbId !== null && item.course_id === row.dbId);
      const quizzes = api.quizResults.filter((item) => row.slugs.includes(item.courseId));
      const studentIds = new Set([...enrolled.map((item) => item.student_id), ...quizzes.map((item) => item.studentId)]);
      return {
        ...row,
        students: studentIds.size,
        progress: avg(enrolled.map((item) => Number(item.progress) || 0)),
        completed: enrolled.filter((item) => item.completed).length,
        quizCount: quizzes.length,
        quizAvg: avg(quizzes.map((item) => item.score)),
        passRate: quizzes.length ? Math.round((quizzes.filter((item) => item.score >= 70).length / quizzes.length) * 100) : null,
      };
    });

    const titleOf = (courseId) => courses.find((course) => course.slugs.includes(String(courseId)) || String(course.dbId) === String(courseId))?.title;
    const map = new Map();
    const touch = (id, name, email) => {
      if (!map.has(id)) map.set(id, { id, name, email, enrollments: [], quizzes: [], last: null });
      return map.get(id);
    };
    api.enrollments.forEach((item) => {
      const student = touch(item.student_id, item.student_name, item.student_email);
      student.enrollments.push({ title: courses.find((course) => course.dbId === item.course_id)?.title || "Formation", progress: Number(item.progress) || 0, completed: Boolean(item.completed), date: item.enrolled_at });
    });
    api.quizResults.forEach((item) => {
      const student = touch(item.studentId, item.studentName, item.studentEmail);
      student.quizzes.push({ ...item, courseTitle: item.courseTitle || titleOf(item.courseId) || "Formation" });
    });
    const students = [...map.values()].map((student) => {
      const dates = [...student.enrollments.map((e) => e.date), ...student.quizzes.map((q) => q.date)].filter(Boolean).sort((a, b) => new Date(b) - new Date(a));
      return {
        ...student,
        last: dates[0] || null,
        progress: avg(student.enrollments.map((e) => e.progress)),
        quizAvg: avg(student.quizzes.map((q) => q.score)),
      };
    }).sort((a, b) => new Date(b.last || 0) - new Date(a.last || 0));

    const activity = [
      ...api.enrollments.map((item) => ({ id: `e-${item.id}`, kind: "enroll", date: item.enrolled_at, text: `${item.student_name} s'est inscrit·e à ${courses.find((course) => course.dbId === item.course_id)?.title || "une formation"}` })),
      ...api.quizResults.map((item) => ({ id: `q-${item.studentId}-${item.date}-${item.courseId}`, kind: "quiz", date: item.date, text: `${item.studentName} a obtenu ${item.score} % au quiz « ${item.quizTitle || item.courseTitle || titleOf(item.courseId) || "quiz"} »` })),
    ].filter((item) => item.date).sort(byDateDesc);

    const allProgress = api.enrollments.map((item) => Number(item.progress) || 0);
    const allScores = api.quizResults.map((item) => item.score);
    const toFollow = api.enrollments
      .filter((item) => !item.completed && (Number(item.progress) || 0) < 25 && Date.now() - new Date(item.enrolled_at).getTime() > 7 * 86400000)
      .map((item) => ({ id: item.id, name: item.student_name, email: item.student_email, progress: Number(item.progress) || 0, title: courses.find((course) => course.dbId === item.course_id)?.title || "Formation", date: item.enrolled_at }));

    return {
      courses,
      students,
      activity,
      toFollow,
      quizResults: [...api.quizResults].map((item) => ({ ...item, courseTitle: item.courseTitle || titleOf(item.courseId) || "Formation" })),
      progressAvg: avg(allProgress),
      scoreAvg: avg(allScores),
      completedCount: api.enrollments.filter((item) => item.completed).length,
      catalog,
      unread: activity.filter((item) => new Date(item.date).getTime() > seenAt).length,
      loaded: api.loaded,
      error: api.error,
    };
  }, [api, mineCatalog, catalog, seenAt]);

  const markSeen = useCallback(() => {
    const now = Date.now();
    localStorage.setItem(SEEN_KEY, String(now));
    setSeenAt(now);
  }, []);

  return { ...data, refresh, markSeen };
}
