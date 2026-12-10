import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { useCallback, useEffect, useRef, useState } from "react";

gsap.registerPlugin(Flip, useGSAP);

const RING = 2 * Math.PI * 15; // circonférence de l'anneau d'autoplay (rayon 15 dans une boîte 36)

/**
 * Galerie « Flip » : un grand visuel à gauche, les autres en vignettes à droite. Choisir une vignette
 * (ou Précédent / Suivant / l'autoplay) échange les deux images avec GSAP Flip.
 *
 * items    : [{ src, alt, title, note? }]
 * action   : (item) => ReactNode, affiché sous la légende (ex. un lien vers la formation)
 * interval : secondes avant le passage automatique (0 = désactivé)
 * duration : durée de l'échange en secondes
 */
export function FlipGallery({ items, interval = 5, duration = 0.9, label = "Galerie", action, className = "" }) {
  const root = useRef(null);
  const ring = useRef(null);
  const caption = useRef(null);
  const busy = useRef(false);
  const count = items.length;
  const [view, setView] = useState({ active: 0, slots: items.map((_, i) => i).slice(1) });
  const [shown, setShown] = useState(0);
  const words = useRef(null);
  const placed = useRef(view);
  const { active, slots } = view;

  const placeOf = (i, v) => root.current.querySelector(i === v.active ? "[data-viewer]" : `[data-slot="${v.slots.indexOf(i)}"]`);
  const frames = () => gsap.utils.toArray("[data-frame]", root.current);

  const settle = useCallback(() => {
    if (!root.current) return;
    frames().forEach((f, i) => Flip.fit(f, placeOf(i, placed.current), { scale: false }));
  }, []);

  useEffect(() => {
    settle();
    const ro = new ResizeObserver(settle);
    ro.observe(root.current);
    return () => ro.disconnect();
  }, [settle]);

  const show = useCallback(
    (target) => {
      const to = ((target % count) + count) % count;
      if (to === active || busy.current) return;
      setView((v) => ({ active: to, slots: v.slots.map((s) => (s === to ? v.active : s)) }));
    },
    [active, count],
  );

  useEffect(() => {
    if (!root.current || placed.current.active === view.active) return;
    const from = placed.current.active;
    placed.current = view;
    const fs = frames();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      queueMicrotask(() => setShown(view.active));
      settle();
      return;
    }
    busy.current = true;
    gsap.set(fs[view.active], { zIndex: 3 });
    gsap.set(fs[from], { zIndex: 2 });
    Flip.fit(fs[from], placeOf(from, view), { scale: false, duration, ease: "power3.inOut" });
    Flip.fit(fs[view.active], placeOf(view.active, view), {
      scale: false,
      duration,
      ease: "power3.inOut",
      onComplete: () => {
        busy.current = false;
        gsap.set(fs, { zIndex: 1 });
      },
    });
    const lines = caption.current ? Array.from(caption.current.children) : [];
    words.current?.kill();
    words.current = gsap
      .timeline()
      .to(lines, { yPercent: -50, opacity: 0, duration: 0.25, ease: "power2.in", stagger: 0.03 })
      .add(() => setShown(view.active))
      .fromTo(lines, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.7, ease: "power3.out", stagger: 0.06, immediateRender: false }, "+=0.15");
  }, [view, duration, settle]);

  // Autoplay : l'anneau se remplit, puis l'image suivante arrive. Pause au survol, au focus ou hors écran.
  const timer = useRef(null);
  const paused = useRef({ hover: false, away: false });
  const started = useRef(false);
  useGSAP(
    () => {
      if (!ring.current) return;
      if (!interval || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.set(ring.current, { strokeDashoffset: RING });
        return;
      }
      timer.current = gsap.fromTo(ring.current, { strokeDashoffset: RING }, { strokeDashoffset: 0, duration: interval, ease: "none", delay: started.current ? duration * 0.6 : 0, onComplete: () => show(active + 1) });
      started.current = true;
      if (paused.current.hover || paused.current.away) timer.current.pause();
      return () => {
        timer.current?.kill();
      };
    },
    { dependencies: [active, interval, show], revertOnUpdate: true },
  );

  const hold = () => {
    const p = paused.current;
    if (p.hover || p.away) timer.current?.pause();
    else timer.current?.resume();
  };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      paused.current.away = !e.isIntersecting;
      hold();
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const nudge = (slot, on) => {
    const img = frames()[slots[slot]]?.firstElementChild;
    if (img) gsap.to(img, { scale: on ? 1.06 : 1, duration: 0.7, ease: "power3.out" });
  };

  const it = items[shown];
  const pad = (v) => String(v).padStart(2, "0");
  const ctrl = "cursor-pointer border-0 bg-transparent p-0 font-semibold text-white transition-opacity duration-300 hover:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";
  const side = "cursor-pointer border-0 bg-transparent p-0 font-semibold text-foreground transition-opacity duration-300 hover:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current";

  return (
    <section
      ref={root}
      aria-roledescription="carrousel"
      aria-label={label}
      onPointerEnter={() => { paused.current.hover = true; hold(); }}
      onPointerLeave={() => { paused.current.hover = false; hold(); }}
      onFocus={() => { paused.current.hover = true; hold(); }}
      onBlur={() => { paused.current.hover = false; hold(); }}
      style={{ "--gh": "min(68svh, 560px)" }}
      className={`relative grid gap-3 lg:grid-cols-[minmax(0,1fr)_calc(var(--gh)_*_0.725_+_1.2vw)] lg:gap-0 ${className}`}
    >
      {/* Emplacement du grand visuel ; la légende et les commandes sont posées dessus sur une barre unie. */}
      <div data-viewer className="relative aspect-[4/5] w-full rounded-lg bg-border sm:aspect-[4/3] lg:aspect-auto lg:h-[var(--gh)]">
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-end p-3 text-white sm:p-4">
          <div className="flex items-end justify-between gap-4 rounded-md bg-ink/85 p-4 sm:p-5">
            <div ref={caption} className="min-w-0 overflow-hidden">
              <p className="font-display text-[clamp(1.25rem,2.2vw,2rem)] font-extrabold leading-tight tracking-tight">{it.title}</p>
              {it.note && <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-white/75">{it.note}</p>}
              {action && <div className="pointer-events-auto mt-3">{action(it)}</div>}
            </div>
            <div className="pointer-events-auto flex shrink-0 items-center gap-3 text-sm sm:gap-4">
              <button type="button" onClick={() => show(active - 1)} className={`${ctrl} lg:hidden`}>
                Préc.
              </button>
              <div className="relative grid size-11 place-items-center">
                <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                  <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.5" />
                  <circle ref={ring} cx="18" cy="18" r="15" fill="none" stroke="#66b878" strokeWidth="2" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING} />
                </svg>
                <span className="text-xs tabular-nums" aria-hidden="true">{pad(active + 1)}</span>
              </div>
              <button type="button" onClick={() => show(active + 1)} className={`${ctrl} lg:hidden`}>
                Suiv.
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* À droite : Précédent / Suivant puis une colonne de vignettes. Sous 1024 px : une rangée de vignettes. */}
      <div className="lg:flex lg:h-[var(--gh)]">
        <div className="hidden flex-1 items-end justify-center gap-6 text-sm lg:flex">
          <button type="button" onClick={() => show(active - 1)} className={side}>Préc.</button>
          <button type="button" onClick={() => show(active + 1)} className={side}>Suiv.</button>
        </div>
        <ul className="grid grid-cols-4 gap-2 lg:h-full lg:w-[calc((var(--gh)_-_2.4vw)/4*4/3*1.1)] lg:shrink-0 lg:grid-cols-1 lg:grid-rows-4 lg:gap-[0.8vw]">
          {slots.map((i, k) => (
            <li key={k} className="lg:min-h-0">
              <button
                type="button"
                data-slot={k}
                onClick={() => show(i)}
                onPointerEnter={() => nudge(k, true)}
                onPointerLeave={() => nudge(k, false)}
                aria-label={`Afficher ${items[i].title}`}
                className="relative block aspect-square w-full cursor-pointer rounded-md bg-border outline-offset-2 focus-visible:outline-2 focus-visible:outline-current lg:aspect-auto lg:h-full"
              />
            </li>
          ))}
        </ul>
      </div>

      {/* Les images, ajustées sur leur emplacement et déplacées par Flip. Elles ne sont jamais reconstruites. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {items.map((t, i) => (
          <div key={t.src + i} data-frame className="absolute left-0 top-0 z-[1] overflow-hidden rounded-md">
            <img src={t.src} alt="" className="size-full object-cover" />
          </div>
        ))}
      </div>

      <p className="sr-only" aria-live="polite">
        {items[active].title}, {active + 1} sur {count}. {items[active].alt}
      </p>
    </section>
  );
}

export default FlipGallery;
