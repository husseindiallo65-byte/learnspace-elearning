import ConcentricRingsLoader from "./ui/loading-animation-1.jsx";

// Écran de chargement plein écran (preloader du site).
export default function PageLoader() {
  return (
    <div className="page-refresh-loader" role="status" aria-label="Chargement de la page">
      <ConcentricRingsLoader size={140} color="#00f08b" text="Chargement…" />
    </div>
  );
}
