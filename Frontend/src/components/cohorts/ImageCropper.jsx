import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import "./cohorts.css";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_SOURCE_BYTES = 8 * 1024 * 1024; // fichier d'origine ; l'image recadrée envoyée au serveur pèse bien moins
const OUT_W = 1280;
const OUT_H = 720; // ratio 16/9 commun à toutes les couvertures

function paint(canvas, img, w, h, zoom, px, py) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, (w - dw) / 2 + px * ((dw - w) / 2), (h - dh) / 2 + py * ((dh - h) / 2), dw, dh);
}

/**
 * Champ « Image de couverture » : import depuis l'ordinateur, validation (format, taille), recadrage 16/9
 * (zoom + position), prévisualisation, remplacement et suppression.
 * value : URL de l'image affichée (null si aucune) ; onChange(dataUrl | null) : nouvelle image recadrée, ou null = supprimée.
 */
export default function ImageCropper({ value, onChange }) {
  const inputRef = useRef(null);
  const canvasRef = useRef(null);
  const [source, setSource] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [px, setPx] = useState(0);
  const [py, setPy] = useState(0);
  const [error, setError] = useState("");

  const redraw = useCallback(() => {
    if (source && canvasRef.current) paint(canvasRef.current, source, 640, 360, zoom, px, py);
  }, [source, zoom, px, py]);
  useEffect(() => { redraw(); }, [redraw]);

  function pickFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (!ACCEPTED.includes(file.type)) { setError("Format non accepté : choisis une image JPEG, PNG ou WebP."); return; }
    if (file.size > MAX_SOURCE_BYTES) { setError("Image trop lourde (8 Mo maximum)."); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (img.naturalWidth < 400 || img.naturalHeight < 225) { setError("Image trop petite (400 × 225 px minimum)."); return; }
      setZoom(1); setPx(0); setPy(0); setSource(img);
    };
    img.onerror = () => { URL.revokeObjectURL(url); setError("Impossible de lire cette image."); };
    img.src = url;
  }

  function apply() {
    const out = document.createElement("canvas");
    paint(out, source, OUT_W, OUT_H, zoom, px, py);
    onChange(out.toDataURL("image/jpeg", 0.86));
    setSource(null);
  }

  return (
    <div className="co-cropper">
      <input ref={inputRef} type="file" accept={ACCEPTED.join(",")} onChange={pickFile} hidden aria-label="Importer une image de couverture" />
      {error && <p className="co-alert is-error" role="alert">{error}</p>}

      {source ? (
        <>
          <div className="co-cropper-stage"><canvas ref={canvasRef} aria-label="Aperçu du recadrage" /></div>
          <div className="co-cropper-controls">
            <label>Zoom<input type="range" min="1" max="3" step="0.02" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
            <label>Horizontal<input type="range" min="-1" max="1" step="0.02" value={px} onChange={(e) => setPx(Number(e.target.value))} /></label>
            <label>Vertical<input type="range" min="-1" max="1" step="0.02" value={py} onChange={(e) => setPy(Number(e.target.value))} /></label>
          </div>
          <div className="co-cropper-row">
            <button type="button" className="co-btn is-primary is-small" onClick={apply}>Appliquer le recadrage</button>
            <button type="button" className="co-btn is-small" onClick={() => setSource(null)}>Annuler</button>
          </div>
        </>
      ) : (
        <>
          <div className="co-cropper-stage">
            {value ? <img src={value} alt="Prévisualisation de la couverture" /> : <p className="co-chart-empty">Aucune image : une image par défaut sera affichée.</p>}
          </div>
          <div className="co-cropper-row">
            <button type="button" className="co-btn is-small" onClick={() => inputRef.current?.click()}>
              <ImagePlus size={14} aria-hidden="true" /> {value ? "Remplacer l’image" : "Importer une image"}
            </button>
            {value && <button type="button" className="co-btn is-small is-danger" onClick={() => onChange(null)}><Trash2 size={13} aria-hidden="true" /> Supprimer l’image</button>}
          </div>
          <p className="co-sub">JPEG, PNG ou WebP · 8 Mo max · recadrage automatique en 16/9.</p>
        </>
      )}
    </div>
  );
}
