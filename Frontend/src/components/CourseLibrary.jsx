import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { getCoursesApi } from "../utils/apiCourses.js";
import "./CourseLibrary.css";

export default function CourseLibrary() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCoursesApi()
      .then((data) => setCourses(data.courses))
      .catch((err) => console.error("Erreur chargement cours:", err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p>Chargement des cours...</p>;

  return (
    <section className="course-library">
      <header className="library-header">
        <span className="library-badge">RESSOURCES</span>
        <h1>Bibliothèque de cours</h1>
        <p>Télécharge tes supports de formation et apprends à ton rythme.</p>
      </header>

      <div className="library-grid">
        {courses.map((course) => (
          <article className="pdf-card" key={course.id}>
            <div className="pdf-icon" aria-hidden="true">
              <FileText size={23} />
              <span>PDF</span>
            </div>

            <div className="pdf-content">
              <span className="pdf-category">{course.category_name}</span>
              <h2>{course.title}</h2>
              <p>{course.description}</p>
              <span className="pdf-size">Support PDF · bientôt disponible</span>
            </div>

            <button type="button" className="pdf-download" disabled>
              <span>Téléchargement bientôt disponible</span>
              <Download size={17} />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
