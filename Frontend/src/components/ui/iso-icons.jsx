/**
 * Illustrations isométriques « à plat » pour les cartes de catégories.
 * Palette inspirée de l'image de référence : ardoise, pêche, orange, gris clair, vert sauge.
 * Chaque scène est un SVG 200 × 120 dessiné avec quelques primitives (boîte, cylindre, plan, feuille).
 */
const C = {
  bg: "#5a7f62",
  slate: { t: "#5b6475", l: "#4a5262", r: "#3b4252" },
  light: { t: "#e4dfdc", l: "#d3cdca", r: "#b9b2ae" },
  taupe: { t: "#b3a8a2", l: "#a0958f", r: "#8d837d" },
  peach: { t: "#f8d3bb", l: "#f1bfa1", r: "#e2a98b" },
  orange: { t: "#ee9060", l: "#e08050", r: "#c96a3c" },
  leaf: "#3f6b4a",
  leafLight: "#6f9a5b",
  line: "#2f3644",
};

const U = 9;
const OX = 100;
const OY = 84;
const pt = (x, y, z) => [OX + (x - y) * 0.866 * U, OY + (x + y) * 0.5 * U - z * U];
const pts = (list) => list.map(([x, y, z]) => pt(x, y, z).join(",")).join(" ");

function Poly({ p, fill, opacity }) {
  return <polygon points={pts(p)} fill={fill} opacity={opacity} />;
}

/** Boîte : x vers la droite-bas, y vers la gauche-bas, z vers le haut. */
function Box({ x, y, z = 0, w, d, h, c }) {
  return (
    <g>
      <Poly p={[[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]]} fill={c.l} />
      <Poly p={[[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]]} fill={c.r} />
      <Poly p={[[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]]} fill={c.t} />
    </g>
  );
}

function Cyl({ x, y, z = 0, r, h, c }) {
  const [cx, cy] = pt(x, y, z);
  const rx = r * 1.22 * U * 0.866 * 1.15;
  const ry = r * 0.7 * U * 0.866 * 1.15;
  const hp = h * U;
  return (
    <g>
      <path d={`M${cx - rx},${cy - hp} L${cx - rx},${cy} A${rx},${ry} 0 0 0 ${cx + rx},${cy} L${cx + rx},${cy - hp} Z`} fill={c.l} />
      <path d={`M${cx},${cy - hp} L${cx + rx},${cy - hp} L${cx + rx},${cy} A${rx},${ry} 0 0 1 ${cx},${cy + ry} Z`} fill={c.r} opacity="0.55" />
      <ellipse cx={cx} cy={cy - hp} rx={rx} ry={ry} fill={c.t} />
    </g>
  );
}

function Leaf({ x, y, z, dx, dy, w = 3, fill = C.leaf }) {
  const [cx, cy] = pt(x, y, z);
  const tx = cx + dx;
  const ty = cy + dy;
  const mx = (cx + tx) / 2;
  const my = (cy + ty) / 2;
  return <path d={`M${cx},${cy} Q${mx - w},${my} ${tx},${ty} Q${mx + w},${my} ${cx},${cy} Z`} fill={fill} />;
}

function Shadow({ x, y, w, d }) {
  return <Poly p={[[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]]} fill="#000" opacity="0.14" />;
}

/* ---------- Scènes ---------- */

function Web() {
  const row = (z, x0, x1, fill) => (
    <Poly p={[[x0, -2.02, z], [x1, -2.02, z], [x1, -2.02, z + 0.22], [x0, -2.02, z + 0.22]]} fill={fill} />
  );
  return (
    <g>
      <Shadow x={-3.4} y={-2.2} w={9} d={5.4} />
      <Box x={-3} y={-2} w={6} d={4} h={0.35} c={C.light} />
      <Poly p={[[-2.4, -1.4, 0.36], [2.4, -1.4, 0.36], [2.4, 0.5, 0.36], [-2.4, 0.5, 0.36]]} fill={C.slate.l} />
      <Poly p={[[-0.9, 0.8, 0.36], [0.9, 0.8, 0.36], [0.9, 1.6, 0.36], [-0.9, 1.6, 0.36]]} fill={C.slate.t} />
      {/* écran dressé au fond */}
      <Poly p={[[-3, -2, 0.35], [3, -2, 0.35], [3, -2, 4.9], [-3, -2, 4.9]]} fill={C.light.l} />
      <Poly p={[[-2.6, -2.01, 0.8], [2.6, -2.01, 0.8], [2.6, -2.01, 4.5], [-2.6, -2.01, 4.5]]} fill={C.slate.l} />
      {row(3.9, -2.2, -0.6, C.orange.l)}
      {row(3.3, -1.6, 0.8, C.peach.l)}
      {row(2.7, -1.6, -0.2, C.leafLight)}
      {row(2.1, -2.2, 1.3, C.peach.l)}
      {row(1.5, -1.6, 0.4, C.orange.l)}
      {/* tasse */}
      <Cyl x={4.4} y={1.4} r={0.75} h={1.2} c={C.orange} />
      <Cyl x={4.4} y={1.4} z={1.15} r={0.55} h={0.05} c={C.slate} />
    </g>
  );
}

function Design() {
  return (
    <g>
      <Shadow x={-5} y={-2.6} w={10.5} d={6.6} />
      {/* tablette graphique */}
      <Box x={-4.6} y={-2.2} w={6.6} d={4.4} h={0.4} c={C.light} />
      <Poly p={[[-4.2, -1.8, 0.41], [1.6, -1.8, 0.41], [1.6, 1.8, 0.41], [-4.2, 1.8, 0.41]]} fill={C.slate.l} />
      <Poly p={[[-3.4, -1, 0.42], [-1.4, -1, 0.42], [-1.4, 0.2, 0.42], [-3.4, 0.2, 0.42]]} fill={C.orange.t} />
      <Poly p={[[-0.9, -1.1, 0.42], [0.9, -1.1, 0.42], [0.9, 0.3, 0.42], [-0.9, 0.3, 0.42]]} fill={C.peach.t} />
      <Poly p={[[-2.8, 0.7, 0.42], [0.6, 0.7, 0.42], [0.6, 1.1, 0.42], [-2.8, 1.1, 0.42]]} fill={C.leafLight} />
      {/* nuancier */}
      <Box x={3.1} y={-1.8} w={2.6} d={1.8} h={0.5} c={C.peach} />
      <Box x={3.1} y={-1.8} z={0.5} w={2.6} d={1.8} h={0.5} c={C.orange} />
      <Box x={3.1} y={-1.8} z={1} w={2.6} d={1.8} h={0.5} c={C.slate} />
      {/* crayon */}
      <Box x={0.6} y={1.7} w={3.4} d={0.45} h={0.45} c={C.orange} />
      <Box x={4} y={1.7} w={0.7} d={0.45} h={0.45} c={C.peach} />
    </g>
  );
}

function Marketing() {
  return (
    <g>
      <Shadow x={-4.4} y={-2.8} w={9.8} d={6.2} />
      <Box x={-4.2} y={-2.6} w={9} d={5} h={0.35} c={C.light} />
      <Box x={-3.4} y={0.4} w={1.5} d={1.5} h={1.4} c={C.peach} />
      <Box x={-1.5} y={0.0} w={1.5} d={1.5} h={2.5} c={C.orange} />
      <Box x={0.4} y={-0.4} w={1.5} d={1.5} h={3.7} c={C.slate} />
      <Box x={2.3} y={-0.8} w={1.5} d={1.5} h={5} c={C.leafLight && { t: "#8cb56f", l: "#6f9a5b", r: "#59834a" }} />
    </g>
  );
}

function Bureau() {
  const drawer = (x, z) => (
    <g key={`${x}-${z}`}>
      <Poly p={[[x, 0.21, z], [x + 0.62, 0.21, z], [x + 0.62, 0.21, z + 0.7], [x, 0.21, z + 0.7]]} fill={C.light.t} />
    </g>
  );
  return (
    <g>
      <Shadow x={-5} y={-2.4} w={10.6} d={5.6} />
      {/* classeur à tiroirs */}
      <Box x={0.6} y={-2.2} w={3.2} d={2.4} h={4.2} c={C.taupe} />
      {[0, 1, 2, 3].flatMap((r) => [0, 1, 2].map((c) => drawer(0.8 + c * 0.97, 0.25 + r * 1.0)))}
      {/* livres debout */}
      <Box x={-1.2} y={-1.6} w={0.7} d={1.8} h={3.2} c={C.slate} />
      <Box x={-2.0} y={-1.6} w={0.7} d={1.8} h={2.9} c={C.peach} />
      <Box x={-2.8} y={-1.6} w={0.7} d={1.8} h={3.5} c={C.orange} />
      {/* bloc-notes */}
      <Box x={-4.6} y={0.2} w={3.2} d={2.4} h={0.35} c={C.light} />
      <Poly p={[[-4.5, 0.3, 0.36], [-1.5, 0.3, 0.36], [-1.5, 2.5, 0.36], [-4.5, 2.5, 0.36]]} fill={C.orange.t} />
      {/* tasse */}
      <Cyl x={3.6} y={2.4} r={0.75} h={1.2} c={C.orange} />
    </g>
  );
}

function Business() {
  return (
    <g>
      <Shadow x={-4.6} y={-2.2} w={10.4} d={6} />
      {/* mallette */}
      <Box x={-4} y={-1.8} w={6} d={3.2} h={3.8} c={C.orange} />
      <Poly p={[[-4, 1.42, 1.9], [2, 1.42, 1.9], [2, 1.42, 2.1], [-4, 1.42, 2.1]]} fill={C.orange.r} />
      <Box x={-1.4} y={-0.5} z={3.8} w={1.6} d={0.4} h={0.7} c={C.slate} />
      <Poly p={[[-1.2, 1.43, 1.6], [-0.4, 1.43, 1.6], [-0.4, 1.43, 2.4], [-1.2, 1.43, 2.4]]} fill={C.peach.t} />
      {/* piles de pièces */}
      {[0, 1, 2, 3].map((i) => (
        <Cyl key={`a${i}`} x={4.4} y={-0.4} z={i * 0.45} r={0.95} h={0.4} c={i % 2 ? C.peach : C.orange} />
      ))}
      {[0, 1].map((i) => (
        <Cyl key={`b${i}`} x={5.9} y={1.0} z={i * 0.45} r={0.95} h={0.4} c={i % 2 ? C.orange : C.peach} />
      ))}
    </g>
  );
}

function Client() {
  const dot = (x, z, fill) => (
    <Poly key={`${x}-${z}`} p={[[x, -0.99, z], [x + 0.35, -0.99, z], [x + 0.35, -0.99, z + 0.35], [x, -0.99, z + 0.35]]} fill={fill} />
  );
  return (
    <g>
      <Shadow x={-4.4} y={-1.2} w={9.4} d={4.6} />
      <Box x={-4.2} y={-1.2} w={9} d={4} h={0.3} c={C.light} />
      {/* grande bulle */}
      <Poly p={[[-3.6, -1, 0.3], [1.6, -1, 0.3], [1.6, -1, 3.6], [-3.6, -1, 3.6]]} fill={C.peach.l} />
      <Poly p={[[-3, -1, 0.3], [-1.6, -1, 0.3], [-3, -1, -0.8], [-3, -1, 0.3]]} fill={C.peach.l} />
      {dot(-2.6, 1.8, C.slate.l)}
      {dot(-1.4, 1.8, C.slate.l)}
      {dot(-0.2, 1.8, C.slate.l)}
      {/* petite bulle */}
      <Poly p={[[0.4, 1.6, 0.3], [4.6, 1.6, 0.3], [4.6, 1.6, 2.7], [0.4, 1.6, 2.7]]} fill={C.orange.l} />
      <Poly p={[[3.4, 1.6, 0.3], [4.4, 1.6, 0.3], [4.4, 1.6, -0.5], [3.4, 1.6, 0.3]]} fill={C.orange.l} />
      {[1.1, 2.1, 3.1].map((x) => (
        <Poly key={x} p={[[x, 1.59, 1.3], [x + 0.4, 1.59, 1.3], [x + 0.4, 1.59, 1.7], [x, 1.59, 1.7]]} fill={C.light.t} />
      ))}
      {/* casque */}
      <Cyl x={-3.4} y={2.2} r={0.8} h={0.5} c={C.slate} />
    </g>
  );
}

function Perso() {
  const [px, py] = pt(2.4, 0.4, 1.7);
  return (
    <g>
      <Shadow x={-4.4} y={-2} w={10} d={5.6} />
      {/* pile de livres */}
      <Box x={-4} y={-1.4} w={4.2} d={3} h={0.7} c={C.slate} />
      <Box x={-3.7} y={-1.2} z={0.7} w={3.8} d={2.7} h={0.65} c={C.orange} />
      <Box x={-3.9} y={-1.3} z={1.35} w={4} d={2.8} h={0.6} c={C.peach} />
      <Cyl x={-1.9} y={0.1} z={1.95} r={0.55} h={0.05} c={C.light} />
      {/* plante */}
      <Cyl x={2.4} y={0.4} r={1.2} h={1.7} c={C.slate} />
      <Leaf x={2.4} y={0.4} z={1.7} dx={-4} dy={-22} w={4} />
      <Leaf x={2.4} y={0.4} z={1.7} dx={5} dy={-27} w={4} fill={C.leafLight} />
      <Leaf x={2.4} y={0.4} z={1.7} dx={14} dy={-18} w={3.5} />
      <Leaf x={2.4} y={0.4} z={1.7} dx={-14} dy={-14} w={3.5} fill={C.leafLight} />
      <circle cx={px} cy={py} r="0" />
    </g>
  );
}

const scenes = {
  "Développement web": Web,
  "Design graphique": Design,
  "Marketing digital": Marketing,
  Bureautique: Bureau,
  "Entrepreneuriat & Business": Business,
  "Relation client": Client,
  "Développement personnel": Perso,
};

/** Panneau vert sauge contenant l'illustration isométrique de la catégorie. */
export function IsoIllustration({ name, className = "", square = false }) {
  const Scene = scenes[name];
  if (!Scene) return null;
  return (
    <svg viewBox="0 0 200 120" role="img" aria-hidden="true" className={className} preserveAspectRatio="xMidYMid meet">
      {!square && <rect width="200" height="120" rx="10" fill={C.bg} />}
      <g transform="translate(100 62) scale(1.12) translate(-100 -66)"><Scene /></g>
    </svg>
  );
}
