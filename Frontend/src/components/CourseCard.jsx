import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { getFavoritesApi, toggleFavoriteApi, getEnrollmentsApi } from "../utils/apiCourses.js";

export default function CourseCard({ course, image }) {
  const { isAuthenticated } = useAuth();
  const [favorites, setFavorites] = useState([]);
  const [favorite, setFavorite] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resumeChapter, setResumeChapter] = useState(null);
  const [loading, setLoading] = useState(true);

  // Load favorites and progress on mount
  useEffect(() => {
    if (isAuthenticated) {
      Promise.all([
        getFavoritesApi().catch(() => []),
        getEnrollmentsApi().catch(() => [])
      ]).then(([favsData, enrollmentsData]) => {
        // L'API renvoie { favorites: [...] } et { enrollments: [...] }.
        const favs = Array.isArray(favsData) ? favsData : favsData?.favorites || [];
        const enrollments = Array.isArray(enrollmentsData) ? enrollmentsData : enrollmentsData?.enrollments || [];
        setFavorites(favs);
        setFavorite(favs.includes(course.id));

        // Calculate progress from enrollment
        const enrollment = enrollments.find(e => e.course_id === course.id);
        if (enrollment) {
          setProgress(enrollment.progress || 0);
        }
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, course.id]);

  // For resume chapter, we'd need a separate API call or it can be derived from progress
  // For now, we'll keep it simple and just show progress

  function toggleFavorite() {
    if (!isAuthenticated) return;

    const next = favorite ? favorites.filter((id) => id !== course.id) : [...favorites, course.id];
    setFavorites(next);
    setFavorite(!favorite);

    toggleFavoriteApi(course.id).catch(err => {
      console.error("Erreur favori:", err);
      // Revert on error
      setFavorites(favorites);
      setFavorite(favorite);
    });
  }

  if (loading) {
    return (
      <article className="course-card loading">
        <div className={`course-art art-${course.color}`} />
        <div className="course-card-body">
          <div className="course-meta"><span>{course.level}</span><span>◷ {course.duration}</span></div>
          <h3><Link to={`/formations/${course.id}`}>{course.title}</Link></h3>
          <p>{course.shortDescription}</p>
        </div>
      </article>
    );
  }

  return (
    <article className="course-card">
      <div className={`course-art art-${course.color}`}>
        {image || course.image ? <img className="course-art-icon" src={image || course.image} alt="" /> : <span className="course-art-icon">{course.icon}</span>}
        <span className="art-label">{course.category}</span>
        {isAuthenticated && (
          <button className={`favorite-button ${favorite ? "is-favorite" : ""}`} onClick={toggleFavorite} aria-label={favorite ? "Retirer des favoris" : "Ajouter aux favoris"}>
            {favorite ? "♥" : "♡"}
          </button>
        )}
      </div>
      <div className="course-card-body">
        <div className="course-meta"><span>{course.level}</span><span>◷ {course.duration}</span></div>
        <h3><Link to={`/formations/${course.id}`}>{course.title}</Link></h3>
        <p>{course.shortDescription}</p>
        <div className="course-details"><span>▤ {course.modulesCount} modules</span><span>♙ {course.students.toLocaleString("fr-FR")} étudiants</span></div>
        {progress > 0 && <div className="mini-progress"><div><span>Ta progression</span><strong>{progress}%</strong></div><span className="mini-track"><span style={{ width: `${progress}%` }} /></span></div>}
        <div className="course-card-bottom">
          <span className="rating">★ {course.rating}</span>
          <Link to={`/course/${course.id}${resumeChapter ? `?chapter=${resumeChapter.id}` : ""}`} className="text-link">
            {progress > 0 ? "Continuer la formation →" : "Commencer la formation →"}
          </Link>
        </div>
      </div>
    </article>
  );
}