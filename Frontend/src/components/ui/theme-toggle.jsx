import { Moon, Sun } from "lucide-react";
import "./theme-toggle.css";

/* Interrupteur clair / sombre (modèle « ThemeToggle »).
   Composant contrôlé : `isDark` + `onToggle`. Styles dans theme-toggle.css (pas de dépendance à Tailwind). */
export function ThemeToggle({ isDark, onToggle, className = "" }) {
  const handleKeyDown = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onToggle?.();
    }
  };

  return (
    <div
      className={`theme-toggle ${isDark ? "is-dark" : "is-light"} ${className}`.trim()}
      onClick={() => onToggle?.()}
      onKeyDown={handleKeyDown}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Passer au thème clair" : "Passer au thème sombre"}
      title={isDark ? "Thème sombre" : "Thème clair"}
      tabIndex={0}
    >
      <div className="theme-toggle-row">
        <div className="theme-toggle-knob theme-toggle-knob-main">
          {isDark ? <Moon size={16} strokeWidth={1.5} /> : <Sun size={16} strokeWidth={1.5} />}
        </div>
        <div className="theme-toggle-knob theme-toggle-knob-ghost">
          {isDark ? <Sun size={16} strokeWidth={1.5} /> : <Moon size={16} strokeWidth={1.5} />}
        </div>
      </div>
    </div>
  );
}

export default ThemeToggle;
