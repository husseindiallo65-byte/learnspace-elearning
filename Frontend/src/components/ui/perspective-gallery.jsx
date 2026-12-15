import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Galerie en perspective (carrousel 3D).
 * items : [{ title, subtitle, meta, icon: Component, tone: "ink" | "soft" | "light" | "primary" }]
 * onSelect(item, index) est appelé quand on clique sur la carte déjà au centre.
 */
const tones = {
  ink: "bg-ink text-white border-ink",
  soft: "bg-primary-soft text-ink border-primary-soft",
  light: "bg-secondary text-ink border-border",
  primary: "bg-primary text-ink border-primary",
};

export function PerspectiveGallery({ label = "Galerie", items, onSelect, className }) {
  const [active, setActive] = useState(Math.floor(items.length / 2));
  const stage = useRef(null);
  const pos = useRef(active);
  const target = useRef(active);
  const cards = useRef([]);

  useEffect(() => {
    target.current = active;
  }, [active]);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const loop = () => {
      pos.current += (target.current - pos.current) * (reduce ? 1 : 0.1);
      const w = Math.min(280, (stage.current?.clientWidth ?? 800) * 0.46);
      cards.current.forEach((el, i) => {
        if (!el) return;
        const d = i - pos.current;
        const a = Math.min(Math.abs(d), 3);
        el.style.transform = `translate3d(${d * w * 0.74}px,0,${-a * 110}px) rotateY(${Math.max(-1, Math.min(1, -d)) * Math.min(a, 1.4) * 38}deg) scale(${1 - a * 0.04})`;
        el.style.opacity = String(1 - Math.min(a / 3.4, 0.85));
        el.style.zIndex = String(100 - Math.round(a * 10));
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [items.length]);

  const clamp = (n) => Math.max(0, Math.min(items.length - 1, n));

  return (
    <div
      role="group"
      aria-roledescription="carrousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") setActive((a) => clamp(a + 1));
        if (e.key === "ArrowLeft") setActive((a) => clamp(a - 1));
      }}
      className={cn("relative flex w-full flex-col items-center overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", className)}
    >
      <div
        ref={stage}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          setActive(clamp(Math.round(((e.clientX - r.left) / r.width) * (items.length - 1))));
        }}
        className="relative h-[22rem] w-full max-w-5xl [perspective:1400px] [transform-style:preserve-3d]"
      >
        {items.map((item, i) => {
          const Icon = item.icon;
          const isActive = i === active;
          return (
            <div
              key={item.title}
              ref={(el) => { cards.current[i] = el; }}
              className="absolute left-1/2 top-0 -ml-[min(8rem,28vw)] h-full w-[min(16rem,56vw)] will-change-transform"
            >
              <button
                type="button"
                aria-label={`${item.title}, ${item.subtitle}`}
                aria-current={isActive}
                onClick={() => (isActive ? onSelect?.(item, i) : setActive(i))}
                className={cn(
                  "group flex size-full cursor-pointer flex-col justify-between rounded-lg border p-6 text-left shadow-[0_18px_40px_-20px_rgba(0,0,0,0.45)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  tones[item.tone] || tones.light,
                )}
              >
                <span className="flex items-start justify-between">
                  {Icon && <Icon className="size-8" aria-hidden="true" />}
                  <span className="font-display text-sm font-bold opacity-70">{String(i + 1).padStart(2, "0")}</span>
                </span>
                {item.illustration && <span className="block overflow-hidden rounded-lg">{item.illustration}</span>}
                <span className="flex flex-col gap-2">
                  <span className="font-display text-xl font-extrabold leading-tight tracking-tight">{item.title}</span>
                  {item.subtitle && <span className="line-clamp-3 text-sm leading-relaxed opacity-80">{item.subtitle}</span>}
                  <span className="mt-2 flex items-center justify-between border-t border-current/20 pt-3 text-sm font-semibold">
                    {item.meta}
                    <span className={cn("flex items-center gap-1.5 transition-opacity", isActive ? "opacity-100" : "opacity-0")}>
                      Voir <ArrowRight className="size-4" aria-hidden="true" />
                    </span>
                  </span>
                </span>
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex items-center gap-4">
        <button
          type="button"
          aria-label="Précédent"
          onClick={() => setActive((a) => clamp(a - 1))}
          disabled={active === 0}
          className="grid size-10 cursor-pointer place-items-center rounded-full border border-border bg-background outline-none transition-colors hover:border-ink focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-30"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <p className="w-16 text-center text-sm tabular-nums text-muted-foreground" aria-live="polite">
          {active + 1} / {items.length}
        </p>
        <button
          type="button"
          aria-label="Suivant"
          onClick={() => setActive((a) => clamp(a + 1))}
          disabled={active === items.length - 1}
          className="grid size-10 cursor-pointer place-items-center rounded-full border border-border bg-background outline-none transition-colors hover:border-ink focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-30"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
