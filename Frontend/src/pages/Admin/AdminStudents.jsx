import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { formatDate } from "./AdminOverview.jsx";

export default function AdminStudents({ users, enrollments, serverError, loading }) {
  const [query, setQuery] = useState("");
  const students = users.filter((u) => u.role === "STUDENT");
  const counts = useMemo(() => {
    const map = new Map();
    enrollments.forEach((e) => map.set(e.user_id, (map.get(e.user_id) || 0) + 1));
    return map;
  }, [enrollments]);
  const visible = students.filter((s) => `${s.name} ${s.email}`.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr")));

  return (
    <article className="adm-card">
      <header className="adm-card-head">
        <div><h2>Étudiants inscrits</h2><p>{students.length} étudiant(s) sur la plateforme</p></div>
        <label className="adm-inline-search">
          <Search size={15} aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un étudiant…" aria-label="Rechercher un étudiant" />
        </label>
      </header>
      {serverError ? <p className="adm-alert" role="alert">Impossible de charger les étudiants : {serverError}</p>
        : loading ? <p className="adm-empty">Chargement…</p>
        : visible.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Nom</th><th>Email</th><th>Inscrit le</th><th>Formations suivies</th></tr></thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Nom"><strong>{s.name}</strong></td>
                    <td data-label="Email">{s.email}</td>
                    <td data-label="Inscrit le">{formatDate(s.created_at)}</td>
                    <td data-label="Formations suivies">{counts.get(s.id) || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="adm-empty">Aucun étudiant trouvé.</p>}
    </article>
  );
}
