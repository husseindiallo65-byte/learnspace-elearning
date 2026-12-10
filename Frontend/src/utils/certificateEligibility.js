import { getAllChapters } from "../data/courses.js";
import { getProgressApi, getQuizResultsApi } from "./apiCourses.js";

export async function getCertificateEligibilityApi(courseId, settings) {
  const progressData = await getProgressApi().catch(() => ({}));
  const completedChapters = progressData[courseId] || [];
  const completedChapterIds = Array.isArray(completedChapters) ? completedChapters : [];

  // We need course data to get chapters - this will be passed from the component
  // For now, return a basic structure
  const chapters = []; // Will be populated from course data
  const allChaptersCompleted = chapters.length > 0 && chapters.every((chapter) => completedChapterIds.includes(chapter.id));

  const results = await getQuizResultsApi().catch(() => []);
  const courseResults = results.filter((result) => result.courseId === courseId);

  // Get quiz configurations from course
  const moduleQuizzes = []; // Will be populated from course data

  const quizzes = moduleQuizzes.length
    ? moduleQuizzes
    : []; // Will be populated from course data

  const quizStatus = quizzes.map((quiz) => {
    const bestScore = courseResults
      .filter((result) => result.quizId === quiz.id)
      .reduce((best, result) => Math.max(best, Number(result.score) || 0), -1);
    const requiredScore = Math.max(settings.minimumQuizScore, quiz.passingScore);
    return { ...quiz, bestScore, requiredScore, passed: bestScore >= requiredScore };
  });
  const allQuizzesPassed = quizStatus.every((quiz) => quiz.passed);
  const checks = [];

  if (settings.requireAllChapters) checks.push(allChaptersCompleted);
  if (settings.requireQuizPass) checks.push(allQuizzesPassed);

  return {
    eligible: checks.every(Boolean),
    allChaptersCompleted,
    allQuizzesPassed,
    quizStatus,
    chaptersCompleted: completedChapterIds.filter((id) => chapters.some((chapter) => chapter.id === id)).length,
    totalChapters: chapters.length,
  };
}

// Synchronous version for backward compatibility - to be removed once fully migrated
export function getCertificateEligibility(course, settings) {
  // This is kept for backward compatibility but will use stale data
  // Components should use getCertificateEligibilityApi instead
  console.warn("Using deprecated getCertificateEligibility - migrate to getCertificateEligibilityApi");
  return {
    eligible: false,
    allChaptersCompleted: false,
    allQuizzesPassed: false,
    quizStatus: [],
    chaptersCompleted: 0,
    totalChapters: 0,
  };
}