import { useEffect, useId, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { ArrowUp } from "lucide-react";

/* Primitives visuelles du dashboard étudiant (langage de design Corbel). */

export const EXPO = [0.16, 1, 0.3, 1];
export const IN_OUT = [0.65, 0, 0.35, 1];
export const BACK = [0.22, 1, 0.36, 1];

export const initialsOf = (name) =>
  String(name || "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "É";

export const hueOf = (text) => [...String(text || "x")].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;

export function Avatar({ name, photo, size = 36 }) {
  if (photo) {
    return <img src={photo} alt="" className="flex-none rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span className="cb-av" style={{ "--h": hueOf(name), width: size, height: size, fontSize: size <= 28 ? 11 : 13 }} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}

/** Un chiffre qui compte jusqu'à sa valeur. */
export function Count({ value, format = (n) => String(Math.round(n)), duration = 1.2, delay = 0, className }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduce) { mv.set(value); return undefined; }
    const controls = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => controls.stop();
  }, [value, duration, delay, reduce, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

export function RiseTitle({ text }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1 aria-label={text} className="text-[26px] font-semibold leading-[1.1] tracking-[-0.025em] sm:text-[30px] lg:text-[clamp(28px,2.4vw,36px)]">
      {words.map((w, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="inline-block overflow-hidden pb-[.08em] align-top -mb-[.08em]">
            {[...w].map((c, ci) => {
              const d = n++ * 0.02;
              return (
                <motion.span key={ci} className="inline-block" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: EXPO, delay: d }}>
                  {c}
                </motion.span>
              );
            })}
          </span>
          {wi < words.length - 1 ? " " : null}
        </span>
      ))}
    </h1>
  );
}

/** Une carte qui se pose dans l'ordre de lecture. */
export function Land({ i = 0, className = "", children, as = "section", label }) {
  const Comp = as === "section" ? motion.section : motion.div;
  return (
    <Comp
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 26, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, ease: EXPO, delay: 0.05 + i * 0.07 }}
    >
      {children}
    </Comp>
  );
}

export function Pane({ className = "", children, i = 0, label, as }) {
  return <Land i={i} as={as} label={label} className={`cb-pane p-5 max-sm:p-4 ${className}`}>{children}</Land>;
}

export function PaneHead({ title, sub, action }) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em]">{title}</h2>
        {sub && <p className="cb-muted mt-0.5 text-[13px]">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="grid justify-items-center gap-2 rounded-[18px] border border-dashed border-[var(--cb-line-2)] px-5 py-9 text-center">
      <span className="cb-well grid h-11 w-11 place-items-center rounded-full"><Icon size={20} aria-hidden="true" /></span>
      <b className="text-[14.5px]">{title}</b>
      <p className="cb-muted max-w-[44ch] text-[13px]">{text}</p>
      {action}
    </div>
  );
}

export function ProgressBar({ value, tone = "var(--cb-primary)" }) {
  return (
    <div className="cb-well h-2 w-full overflow-hidden rounded-full" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className="h-full rounded-full" style={{ background: tone }} initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 1.1, ease: EXPO, delay: 0.3 }} />
    </div>
  );
}

/* ── Cartes statistiques ───────────────────────────────────────────────── */
export function KpiTile({ i, tone, label, value, format, caption, children }) {
  return (
    <motion.article
      className={`cb-tile cb-${tone} grid min-w-0 gap-3 px-5 pb-5 pt-[18px] max-sm:gap-2 max-sm:p-4`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: BACK, delay: 0.2 + i * 0.08 }}
      whileHover={{ y: -3, transition: { duration: 0.45, ease: BACK } }}
    >
      <h2 className="cb-muted text-[12.5px] font-semibold">{label}</h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-1.5">
          <p className="whitespace-nowrap text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] max-sm:text-[28px]">
            <Count value={value} format={format} duration={1.3} delay={0.4} />
          </p>
          <p className="cb-faint text-[12.5px]">{caption}</p>
        </div>
        <div className="flex h-11 flex-none items-end justify-end max-sm:hidden" aria-hidden="true">{children}</div>
      </div>
    </motion.article>
  );
}

export function MiniBars({ values, delay = 0 }) {
  const max = Math.max(1, ...values);
  return (
    <span className="flex h-[42px] items-stretch gap-[5px]">
      {values.map((v, i) => (
        <span key={i} className="cb-well relative w-[11px] overflow-hidden rounded-[5px]">
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{ background: i === values.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)" }}
            initial={{ y: "100%" }}
            animate={{ y: `${100 - Math.max(v > 0 ? 12 : 0, (v / max) * 100)}%` }}
            transition={{ duration: 1, ease: EXPO, delay: delay + i * 0.08 }}
          />
        </span>
      ))}
    </span>
  );
}

export function MiniRing({ share, delay = 0 }) {
  return (
    <span className="relative h-[46px] w-[46px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-well)" />
        <motion.circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-c3)" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: share }} transition={{ duration: 1.4, ease: IN_OUT, delay }} />
      </svg>
    </span>
  );
}

/* ── Jauge de progression globale ──────────────────────────────────────── */
const TICKS = 31;
const GAUGE_ARC = "M30 125 A90 90 0 0 1 210 125";
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
  const r1 = 104, r2 = i % 5 === 0 ? 113 : 109;
  return { x1: 120 + r1 * Math.cos(a), y1: 125 - r1 * Math.sin(a), x2: 120 + r2 * Math.cos(a), y2: 125 - r2 * Math.sin(a) };
});

export function Gauge({ score, caption }) {
  const id = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  useEffect(() => {
    if (reduce) { v.set(score); return undefined; }
    const c = animate(v, score, { duration: 1.7, delay: 0.45, ease: IN_OUT });
    return () => c.stop();
  }, [score, reduce, v]);
  const len = useTransform(v, (x) => x / 100);
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI));
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI));
  const txt = useTransform(v, (x) => `${Math.round(x)}%`);
  const [lit, setLit] = useState(-1);
  useMotionValueEvent(v, "change", (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1;
    setLit((p) => (p === n ? p : n));
  });
  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-[290px]">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={`Progression globale ${score} %`}>
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--cb-c2)" }} />
            <stop offset=".55" style={{ stopColor: "var(--cb-c1)" }} />
            <stop offset="1" style={{ stopColor: "var(--cb-c4)" }} />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke="var(--cb-primary)" strokeWidth={2} strokeLinecap="round" style={{ opacity: i <= lit ? 0.85 : 0.14, transition: "opacity .25s" }} />
          ))}
        </g>
        <path d={GAUGE_ARC} fill="none" stroke="var(--cb-well)" strokeWidth={16} strokeLinecap="round" />
        <motion.path d={GAUGE_ARC} fill="none" stroke={`url(#${id}g)`} strokeWidth={16} strokeLinecap="round" style={{ pathLength: len }} />
        <motion.circle r={10} cx={kx} cy={ky} fill="var(--cb-surface)" stroke="var(--cb-primary)" strokeWidth={3} />
        <motion.circle r={4} cx={kx} cy={ky} fill="var(--cb-primary)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <motion.b className="text-[34px] font-semibold leading-none tracking-[-0.035em]">{txt}</motion.b>
        <small className="cb-faint text-xs">{caption}</small>
      </div>
    </div>
  );
}

/* ── Histogramme d'activité ────────────────────────────────────────────── */
export function BarChart({ items, unit, emptyLabel }) {
  const [active, setActive] = useState(() => { const last = items.map((item) => item.value > 0).lastIndexOf(true); return last >= 0 ? last : items.length - 1; });
  const max = Math.max(1, ...items.map((item) => item.value));
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const current = items[active] || items[items.length - 1];
  return (
    <div>
      <div className="mb-3 flex items-baseline gap-2" aria-live="polite">
        <b className="text-[26px] font-semibold tracking-[-0.03em]">{current ? current.value : 0}</b>
        <span className="cb-muted text-[13px]">{unit} · {current?.full}</span>
        {total === 0 && <span className="cb-faint ml-auto text-xs">{emptyLabel}</span>}
      </div>
      <div className="grid h-[170px] items-end gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} role="img" aria-label={`Histogramme : ${items.map((item) => `${item.full} ${item.value}`).join(", ")}`}>
        {items.map((item, i) => (
          <button
            key={item.key}
            type="button"
            className="group grid h-full min-w-0 grid-rows-[1fr_auto] justify-items-center gap-2 rounded-[12px]"
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
            aria-label={`${item.full} : ${item.value} ${unit}`}
          >
            <span className="cb-well relative flex w-full max-w-[44px] items-end overflow-hidden rounded-[10px]">
              <motion.span
                className="w-full rounded-[10px]"
                style={{ background: i === active ? "var(--cb-primary)" : "var(--cb-c2)", opacity: item.value ? 1 : 0.35 }}
                initial={{ height: 0 }}
                animate={{ height: `${item.value ? Math.max(10, (item.value / max) * 100) : 4}%` }}
                transition={{ duration: 0.9, ease: EXPO, delay: 0.3 + i * 0.05 }}
              />
            </span>
            <span className={`text-[11.5px] ${i === active ? "font-bold" : "cb-faint"}`}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Delta({ children }) {
  return (
    <span className="cb-delta">
      <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
      {children}
    </span>
  );
}

export function useOutsideClose(open, onClose) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open, onClose]);
  return ref;
}
