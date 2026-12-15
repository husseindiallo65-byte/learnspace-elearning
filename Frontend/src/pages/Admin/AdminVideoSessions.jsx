import { Link } from "react-router-dom";
import { Settings } from "lucide-react";
import LiveSessions from "../../components/live/LiveSessions.jsx";
import Replays from "../../components/live/Replays.jsx";

/** Gestion des séances vidéo : toutes les séances BigBlueButton / Google Meet, disponibilité des replays, erreurs d'intégration. */
export default function AdminVideoSessions() {
  return (
    <div className="co-root" style={{ gap: 24 }}>
      <div className="co-actions">
        <Link className="co-btn" to="/admin/settings/video"><Settings size={15} aria-hidden="true" /> Configurer BigBlueButton et Google Meet</Link>
      </div>
      <LiveSessions role="admin" />
      <section>
        <h3 style={{ margin: "0 0 12px" }}>Enregistrements</h3>
        <Replays role="admin" />
      </section>
    </div>
  );
}
