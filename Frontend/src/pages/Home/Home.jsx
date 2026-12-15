import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { animate, motion, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Check,
  ClipboardCheck,
  GraduationCap,
  Hammer,
  BookOpen,
  Briefcase,
  Clock3,
  Download,
  Code2,
  Headset,
  Layers,
  Mail,
  Megaphone,
  MonitorPlay,
  Palette,
  Send,
  Sprout,
  Table2,
} from "lucide-react";
import { getCategories, getCatalogCourses } from "../../data/courses.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { getSiteSettings } from "../../utils/adminSettings.js";
import { Button } from "@/components/ui/button.jsx";
import { Card, CardContent, CardDescription, CardFooter, CardTitle } from "@/components/ui/card.jsx";
import { Input } from "@/components/ui/input.jsx";
import { Textarea } from "@/components/ui/textarea.jsx";
import { Label } from "@/components/ui/label.jsx";
import { FlipGallery } from "@/components/ui/flip-gallery.jsx";
import { PerspectiveGallery } from "@/components/ui/perspective-gallery.jsx";
import { IsoIllustration } from "@/components/ui/iso-icons";
import heroImage from "../../assets/hero-bg.jpg";
import heroVideo from "../../assets/5388945_Coll_wavebreak_Class_1280x720.mp4";
import courseReact from "../../assets/course-react.webp";
import courseDesign from "../../assets/course-design.webp";
import courseMarketing from "../../assets/course-marketing.webp";
import entrepreneuriatImg from "../../assets/Entrepreneuriat & Business.jpg";
import courseOffice from "../../assets/course-office.webp";
import "./landing.css";

const categoryIcons = {
  "Développement web": Code2,
  "Design graphique": Palette,
  "Marketing digital": Megaphone,
  Bureautique: Table2,
  "Entrepreneuriat & Business": Briefcase,
  "Relation client": Headset,
  "Développement personnel": Sprout,
};

const courseImages = {
  "Développement web": courseReact,
  "Design graphique": courseDesign,
  "Marketing digital": courseMarketing,
  Bureautique: courseOffice,
  "Entrepreneuriat & Business": entrepreneuriatImg,
};

const method = [
  {
    title: "À ton rythme",
    description: "Accède aux cours quand tu veux et avance selon tes disponibilités.",
    detail: "Sans horaire imposé",
    icon: Clock3,
  },
  {
    title: "Pratique et concret",
    description: "Découvre des notions utiles pour tes études et tes projets.",
    detail: "Cours en vidéo",
    icon: Hammer,
  },
  {
    title: "Garde tes ressources",
    description: "Télécharge les supports de chaque module pour réviser hors ligne.",
    detail: "Ressources à télécharger",
    icon: Download,
  },
  {
    title: "Teste tes connaissances",
    description: "Valide ce que tu as appris avec des quiz à la fin des modules.",
    detail: "Quiz de validation",
    icon: ClipboardCheck,
  },
  {
    title: "Valorise tes progrès",
    description: "Suis ta progression cours après cours et vois ton avancée dans ton espace.",
    detail: "Suivi de progression",
    icon: Award,
  },
  {
    title: "Termine avec un certificat",
    description: "À la fin de ton parcours, consulte ton certificat simulé.",
    detail: "Certificat de fin de parcours",
    icon: GraduationCap,
  },
];

const included = ["Cours en vidéo", "Ressources à télécharger", "Quiz de validation", "Suivi de progression"];

const REVEAL_FROM = {
  up: { y: 44 },
  left: { x: -64 },
  right: { x: 64 },
  scale: { scale: 0.9, y: 28 },
  fade: {},
  line: { scaleX: 0 },
};

/** Apparition au défilement : l'élément s'anime à chaque fois qu'il entre dans l'écran. */
export function Reveal({ as = "div", variant = "up", delay = 0, duration = 0.85, className, children, ...rest }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) {
    const Plain = as;
    return <Plain className={className} {...rest}>{children}</Plain>;
  }
  const Comp = motion[as];
  return (
    <Comp
      className={className}
      initial={{ opacity: 0, ...REVEAL_FROM[variant] }}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1, scaleX: 1 }}
      viewport={{ once: false, amount: 0.15, margin: "0px 0px -6% 0px" }}
      transition={{ duration, delay, ease: [0.16, 1, 0.3, 1] }}
      {...rest}
    >
      {children}
    </Comp>
  );
}

/** Chiffre qui défile jusqu'à sa valeur quand il entre dans l'écran. */
function CountUp({ value, suffix = "" }) {
  const ref = useRef(null);
  const inView = useInView(ref, { margin: "0px 0px -10% 0px" });
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) { setDisplay(value); return undefined; }
    if (!inView) { setDisplay(0); return undefined; }
    const controls = animate(0, value, { duration: 1.4, ease: [0.16, 1, 0.3, 1], onUpdate: (latest) => setDisplay(Math.round(latest)) });
    return () => controls.stop();
  }, [inView, value, reduceMotion]);

  return <span ref={ref}>{display}{suffix}</span>;
}

export function SectionHead({ number, title, titleClassName = "", descriptionClassName = "text-muted-foreground", children, action }) {
  return (
    <div className="relative flex flex-col gap-6 pt-6 md:flex-row md:items-end md:justify-between">
      <Reveal variant="line" duration={1.1} className="absolute inset-x-0 top-0 h-px origin-left bg-ink" aria-hidden="true" />
      <div className="max-w-2xl">
        <Reveal as="p" delay={0.05} className="mb-3 font-display text-sm font-bold text-primary-deep">{number}</Reveal>
        <Reveal as="h2" delay={0.12} className={`font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl ${titleClassName}`}>{title}</Reveal>
        {children && <Reveal as="p" delay={0.2} className={`mt-3 text-base leading-relaxed ${descriptionClassName}`}>{children}</Reveal>}
      </div>
      {action && <Reveal variant="right" delay={0.25}>{action}</Reveal>}
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [contactNotice, setContactNotice] = useState("");
  const heroRef = useRef(null);
  const methodRef = useRef(null);
  const { scrollYProgress: heroScroll } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroVideoY = useTransform(heroScroll, [0, 1], ["0%", "16%"]);
  const { scrollYProgress: methodScroll } = useScroll({ target: methodRef, offset: ["start 70%", "end 65%"] });
  const { isAuthenticated, homePath } = useAuth();
  const siteSettings = getSiteSettings();
  const courses = getCatalogCourses();
  const categories = getCategories().filter((item) => item !== "Toutes");
  const featured = courses[0];
  // Une formation par catégorie (5 maximum), avec l’image locale de sa catégorie.
  const galleryItems = [];
  const seenCategories = new Set();
  for (const course of courses) {
    if (seenCategories.has(course.category) || galleryItems.length === 5) continue;
    seenCategories.add(course.category);
    galleryItems.push({
      src: courseImages[course.category] || heroImage,
      alt: `Illustration de la formation ${course.title}`,
      title: course.title,
      note: course.shortDescription,
      href: `/formations/${course.id}`,
    });
  }
  const tonesCycle = ["ink", "soft", "light", "primary"];
  const categoryItems = categories.map((category, index) => {
    const inCategory = courses.filter((course) => course.category === category);
    return {
      title: category,
      subtitle: inCategory[0]?.shortDescription,
      meta: `${inCategory.length} ${inCategory.length > 1 ? "formations" : "formation"}`,
      icon: categoryIcons[category] || BookOpen,
      illustration: <IsoIllustration name={category} className="block h-auto w-full" />,
      tone: tonesCycle[index % tonesCycle.length],
    };
  });

  const handleContactSubmit = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = formData.get("nom");
    const email = formData.get("email");
    const message = formData.get("message");
    const subject = `Message ${siteSettings.name} de ${name}`;
    const body = `Nom : ${name}\nE-mail : ${email}\n\nMessage :\n${message}`;

    setContactNotice("Votre application de messagerie va s’ouvrir pour envoyer votre message.");
    window.location.href = `mailto:${siteSettings.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="landing-root min-h-screen overflow-x-clip">
      <main>
        {/* Hero : photo en arrière-plan */}
        <section id="accueil" ref={heroRef} className="relative isolate overflow-hidden bg-ink text-white">
          <motion.video
            style={reduceMotion ? undefined : { y: heroVideoY, scale: 1.14 }}
            className="absolute inset-0 -z-20 size-full object-cover"
            src={heroVideo}
            poster={heroImage}
            autoPlay={!reduceMotion}
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            tabIndex={-1}
          />
          <div className="absolute inset-0 -z-10 bg-ink/70" aria-hidden="true" />

          <div className="mx-auto flex min-h-[560px] w-full max-w-6xl flex-col justify-center gap-10 px-5 py-16 sm:px-8 md:min-h-[640px] md:py-24 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <Reveal as="p" delay={0.1} className="mb-5 flex items-center gap-3 text-sm font-semibold text-white/80">
                <span className="h-px w-8 bg-primary" aria-hidden="true" />
                Plateforme d’apprentissage en ligne
              </Reveal>
              <Reveal as="h1" delay={0.2} className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
                Développe tes compétences,{" "}
                <span className="bg-[linear-gradient(var(--color-primary),var(--color-primary))] bg-[length:100%_74%] bg-[position:0_62%] bg-no-repeat px-1 text-ink [box-decoration-break:clone]">construis ton avenir.</span>
              </Reveal>
              <Reveal as="p" delay={0.32} className="mt-6 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
                Des formations pratiques, des formateurs passionnés et un suivi de progression pour avancer vers tes objectifs professionnels.
              </Reveal>
              <Reveal delay={0.44} className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" variant="accent">
                  <Link to="/formations">Explorer les formations <ArrowRight /></Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-white/60 bg-transparent text-white before:bg-white hover:border-white hover:text-ink">
                  {isAuthenticated ? <Link to={homePath}>Mon tableau de bord</Link> : <Link to="/inscription">Créer un compte étudiant</Link>}
                </Button>
              </Reveal>
            </div>

            {featured && (
              <Reveal variant="right" delay={0.55} className="w-full lg:w-80 lg:shrink-0">
              <Link
                to={`/formations/${featured.id}`}
                className="flex w-full items-center justify-between gap-4 rounded-lg border border-border bg-background p-4 text-foreground transition-colors hover:border-ink"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Formation à la une</span>
                  <span className="mt-1 block truncate font-display font-bold">{featured.title}</span>
                  <span className="block text-sm text-muted-foreground">{featured.level} · {featured.duration}</span>
                </span>
                <ArrowUpRight className="size-5 shrink-0" aria-hidden="true" />
              </Link>
              </Reveal>
            )}
          </div>
        </section>

        {/* Chiffres clés : carte qui chevauche légèrement l'en-tête */}
        <section className="relative z-10 mx-auto -mt-12 w-full max-w-6xl px-5 sm:-mt-14 sm:px-8" aria-label="La plateforme en chiffres">
          <Reveal variant="up" duration={0.9}>
            <dl className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background shadow-[0_24px_60px_-28px_rgba(10,10,10,0.35)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {[
                { icon: BookOpen, label: "Formations disponibles", value: courses.length, hint: "Des cours pour tous les niveaux" },
                { icon: Layers, label: "Catégories", value: categories.length, hint: "Des domaines pour progresser" },
                { icon: MonitorPlay, label: "En ligne", value: 100, suffix: " %", hint: "Apprends à ton rythme, partout" },
              ].map((stat, index) => (
                <Reveal key={stat.label} delay={0.1 + index * 0.1} className="group relative flex items-center gap-4 p-6 transition-colors hover:bg-secondary sm:p-7">
                  <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary text-ink transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
                    <stat.icon className="size-6" aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <dd className="order-1 font-display text-4xl font-extrabold leading-none tracking-tight"><CountUp value={stat.value} suffix={stat.suffix} /></dd>
                    <dt className="order-2 mt-1.5 text-sm font-semibold">{stat.label}</dt>
                    <dd className="order-3 mt-0.5 text-xs text-muted-foreground">{stat.hint}</dd>
                  </div>
                  <span className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-primary transition-transform duration-500 group-hover:scale-x-100" aria-hidden="true" />
                </Reveal>
              ))}
            </dl>
          </Reveal>
        </section>

        {/* 01 Catégories */}
        <section id="categories" className="mx-auto w-full max-w-6xl scroll-mt-16 px-5 py-14 sm:px-8 md:py-20">
          <SectionHead number="01" title="Choisis ton domaine." titleClassName="text-primary" descriptionClassName="text-ink">
            Sept domaines pour développer de nouvelles compétences. Survole ou fais défiler la galerie, puis clique sur la carte centrale.
          </SectionHead>
          <Reveal variant="scale" className="mt-10">
          <PerspectiveGallery
            label="Catégories de formations"
            items={categoryItems}
            onSelect={(item) => navigate(`/formations?category=${encodeURIComponent(item.title)}`)}
          />
          </Reveal>
        </section>

        {/* 02 Formations */}
        <section id="formations" className="scroll-mt-16 bg-secondary">
          <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 md:py-20">
            <SectionHead
              number="02"
              title="Formations populaires."
              titleClassName="text-primary"
              descriptionClassName="text-ink"
              action={
                <Button asChild variant="outline" className="self-start md:self-auto">
                  <Link to="/formations">Toutes les formations <ArrowRight /></Link>
                </Button>
              }
            >
              Une sélection pour commencer à apprendre dès aujourd’hui.
            </SectionHead>
            {galleryItems.length >= 5 ? (
              <Reveal variant="scale" className="mt-10">
              <FlipGallery
                label="Formations populaires"
                items={galleryItems}
                action={(item) => (
                  <Link to={item.href} className="inline-flex items-center gap-2 text-sm font-semibold text-primary-deep hover:underline">
                    Voir la formation <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                )}
              />
              </Reveal>
            ) : (
              <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {galleryItems.map((item, index) => (
                  <Reveal as="li" key={item.href} delay={index * 0.08}>
                    <Link to={item.href} className="block rounded-lg border border-border bg-background p-5 hover:border-ink">
                      <span className="font-display text-lg font-bold">{item.title}</span>
                      <span className="mt-1 block text-sm text-muted-foreground">{item.note}</span>
                    </Link>
                  </Reveal>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* 03 Méthode */}
        <section id="methode" className="mx-auto w-full max-w-6xl scroll-mt-16 px-5 py-14 sm:px-8 md:py-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <Reveal variant="left" className="lg:sticky lg:top-28">
                <p className="mb-3 font-display text-sm font-bold text-primary-deep">03</p>
                <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">Apprends <span className="text-primary">autrement.</span></h2>
                <p className="mt-4 max-w-md text-base leading-relaxed text-ink">
                  Tout ce qu’il te faut pour progresser à ton rythme, sans pression et avec des repères clairs à chaque étape.
                </p>

                <ul className="mt-8 grid gap-3 border-t border-border pt-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {included.map((label) => (
                    <li key={label} className="flex items-center gap-3 text-sm font-medium">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-ink">
                        <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                      </span>
                      {label}
                    </li>
                  ))}
                </ul>

                <Button asChild size="lg" className="mt-8">
                  <Link to="/formations">Commencer une formation <ArrowRight /></Link>
                </Button>
              </Reveal>
            </div>

            <ol ref={methodRef} className="relative lg:col-span-7">
              <span className="absolute bottom-10 left-[1.65rem] top-10 hidden w-px bg-border sm:block" aria-hidden="true" />
              <motion.span className="absolute bottom-10 left-[1.65rem] top-10 hidden w-px origin-top bg-primary-deep sm:block" style={reduceMotion ? undefined : { scaleY: methodScroll }} aria-hidden="true" />
              {method.map((item, index) => {
                const Icon = item.icon;
                return (
                  <Reveal as="li" variant="right" key={item.title} className="relative sm:pl-20">
                    <span className="absolute left-0 top-8 hidden size-[3.3rem] place-items-center rounded-full bg-primary font-display text-sm font-bold text-ink ring-8 ring-background sm:grid">
                      0{index + 1}
                    </span>
                    <div className="group mb-5 rounded-lg border border-border bg-background p-6 transition-colors hover:border-ink sm:p-8">
                      <div className="flex items-start justify-between gap-4">
                        <span className="grid size-12 place-items-center rounded-md bg-primary text-ink">
                          <Icon className="size-6" aria-hidden="true" />
                        </span>
                        <span className="font-display text-sm font-bold text-muted-foreground sm:hidden">0{index + 1}</span>
                        <span className="hidden rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted-foreground sm:inline-block">{item.detail}</span>
                      </div>
                      <h3 className="mt-6 font-display text-2xl font-extrabold tracking-tight">{item.title}</h3>
                      <p className="mt-2 max-w-md leading-relaxed text-muted-foreground">{item.description}</p>
                      <p className="mt-4 text-xs font-semibold text-muted-foreground sm:hidden">{item.detail}</p>
                    </div>
                  </Reveal>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Appel à l'action */}
        <section className="mx-auto w-full max-w-6xl px-5 pb-14 sm:px-8 md:pb-20">
          <Reveal variant="scale" className="flex flex-col gap-6 rounded-lg bg-ink p-8 text-white md:flex-row md:items-center md:justify-between md:p-12">
            <div className="max-w-xl">
              <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Prêt à commencer à apprendre ?</h2>
              <p className="mt-3 text-[#b3b3b3]">Choisis une formation et fais ton premier pas.</p>
            </div>
            <Button asChild variant="accent" size="lg" className="self-start md:self-auto">
              <Link to="/formations">Découvrir les cours <ArrowRight /></Link>
            </Button>
          </Reveal>
        </section>

        {/* 04 Contact */}
        <section id="contact" className="mx-auto w-full max-w-6xl scroll-mt-16 px-5 pb-16 sm:px-8 md:pb-24">
          <div className="grid overflow-hidden rounded-lg border border-border lg:grid-cols-12">
            <Reveal variant="left" className="flex flex-col justify-between gap-10 bg-secondary p-6 sm:p-10 lg:col-span-5">
              <div>
                <p className="mb-3 font-display text-sm font-bold text-primary-deep">04</p>
                <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Une question ?<br /><span className="text-primary">Écrivons-nous.</span></h2>
                <p className="mt-4 max-w-sm text-base leading-relaxed text-ink">
                  Une question sur une formation, ton espace ou ton certificat ? Envoie-nous un message.
                </p>
              </div>

              <ul className="flex flex-col divide-y divide-border border-y border-border">
                <li>
                  <a href={`mailto:${siteSettings.supportEmail}`} className="group flex items-center gap-4 py-5">
                    <span className="grid size-11 shrink-0 place-items-center rounded-md bg-ink text-white">
                      <Mail className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">E-mail</span>
                      <span className="block break-all font-semibold group-hover:underline">{siteSettings.supportEmail}</span>
                    </span>
                  </a>
                </li>
                <li className="flex items-center gap-4 py-5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary-soft text-ink">
                    <Send className="size-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Comment ça marche</span>
                    <span className="block text-sm font-medium leading-relaxed">Ton application de messagerie s’ouvre avec le message déjà rédigé.</span>
                  </span>
                </li>
              </ul>
            </Reveal>

            <Reveal as="form" variant="right" delay={0.1} onSubmit={handleContactSubmit} className="flex flex-col gap-5 bg-background p-6 sm:p-10 lg:col-span-7">
              <h3 className="font-display text-xl font-extrabold tracking-tight">Envoie-nous un message</h3>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="contact-nom">Nom</Label>
                  <Input id="contact-nom" name="nom" autoComplete="name" placeholder="Ton nom" required />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="contact-email">Adresse e-mail</Label>
                  <Input id="contact-email" name="email" type="email" autoComplete="email" placeholder="toi@exemple.com" required />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="contact-message">Message</Label>
                <Textarea id="contact-message" name="message" rows={6} placeholder="Écris ton message ici" required />
              </div>
              {contactNotice && <p role="status" className="rounded-md bg-primary-soft px-4 py-3 text-sm font-medium">{contactNotice}</p>}
              <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start">
                <Send /> Envoyer le message
              </Button>
            </Reveal>
          </div>
        </section>
      </main>
    </div>
  );
}
