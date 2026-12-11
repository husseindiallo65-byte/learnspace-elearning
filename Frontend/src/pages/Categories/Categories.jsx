import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { getCategories, getCatalogCourses } from "../../data/courses.js";
import { Button } from "@/components/ui/button.jsx";
import ReadingMorphCard from "@/components/ui/reading-morph-card.jsx";
import { Reveal } from "../Home/Home.jsx";
import bannerImage from "../../assets/Ton domaines.jpg";
import courseReact from "../../assets/course-react.webp";
import courseDesign from "../../assets/course-design.webp";
import courseMarketing from "../../assets/course-marketing.webp";
import courseOffice from "../../assets/course-office.webp";
import entrepreneuriatImg from "../../assets/Entrepreneuriat & Business.jpg";
import relationClientImg from "../../assets/Relation client.jpg";
import developpementPersonnelImg from "../../assets/Développement personnel.jpg";

import "../Home/landing.css";


const categoryImages = {
  "Développement web": courseReact,
  "Design graphique": courseDesign,
  "Marketing digital": courseMarketing,
  Bureautique: courseOffice,
  "Entrepreneuriat & Business": entrepreneuriatImg,
  "Relation client": relationClientImg,
  "Développement personnel": developpementPersonnelImg,
};

export default function Categories() {
  const navigate = useNavigate();
  const courses = getCatalogCourses();
  const categories = getCategories().filter((item) => item !== "Toutes");

  return (
    <div className="landing-root min-h-screen overflow-x-clip bg-background">
      <header className="relative isolate overflow-hidden bg-ink text-white">
        <img src={bannerImage} alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full object-cover object-center" />
        <div className="absolute inset-0 -z-10 bg-ink/85" aria-hidden="true" />
        <div className="mx-auto w-[min(1160px,100%-40px)] py-14 md:py-20">
          <nav aria-label="Fil d’Ariane" className="mb-6 text-sm font-medium text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.6)]">
            <Link to="/" className="underline-offset-4 hover:underline">Accueil</Link> <span aria-hidden="true">/</span> <span>Catégories</span>
          </nav>
          <Reveal as="h1" className="max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight text-white [text-shadow:0_2px_12px_rgb(0_0_0/0.55)] sm:text-5xl md:text-6xl">
            Choisis ton <span className="text-primary">domaine</span>.
          </Reveal>
          <Reveal as="p" delay={0.1} className="mt-5 max-w-xl text-base font-medium leading-relaxed text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.65)] md:text-lg">
            Une sélection de domaines pour développer de nouvelles compétences, avec des cours en vidéo, des quiz et un suivi de progression.
          </Reveal>
        </div>
      </header>

      <main className="mx-auto w-[min(1160px,100%-40px)] py-14 md:py-20">
        <div className="flex flex-col gap-2 pb-8 md:flex-row md:items-end md:justify-between">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Tous les domaines</h2>
          <p className="text-sm text-muted-foreground">Survole une carte pour la découvrir, puis ouvre le domaine.</p>
        </div>

        <ul className="grid gap-6 md:grid-cols-2">
          {categories.map((category) => {
            const inCategory = courses.filter((course) => course.category === category);
            const hours = inCategory.reduce((total, course) => total + (parseInt(course.duration, 10) || 0), 0);
            const modules = inCategory.reduce((total, course) => total + (course.modulesCount || 0), 0);
            const levels = [...new Set(inCategory.map((course) => course.level).filter(Boolean))];
            const cover = categoryImages[category] || bannerImage;
            return (
              <Reveal as="li" key={category} variant="fade" viewport={{ once: true, amount: 0.1 }}>
                <ReadingMorphCard
                  title={category}
                  author={`${inCategory.length} ${inCategory.length > 1 ? "formations" : "formation"}`}
                  synopsis={inCategory[0]?.shortDescription || ""}
                  scenes={[
                    { src: cover, alt: `Illustration du domaine ${category}` },
                    ...(cover !== bannerImage ? [{ src: bannerImage, alt: "Apprenants en atelier" }] : []),
                  ]}
                  stats={[
                    { value: String(inCategory.length), label: "Formations" },
                    { value: String(modules), label: "Modules" },
                    { value: levels.length === 1 ? levels[0] : "Tous niveaux", label: "Niveau" },
                    { value: hours ? `${hours} h` : "—", label: "Durée totale", restOnly: true },
                  ]}
                  resumeLabel="Voir les formations"
                  onResume={() => navigate(`/formations?category=${encodeURIComponent(category)}`)}
                  height="360px"
                />
              </Reveal>
            );
          })}
        </ul>

        <Reveal variant="fade" viewport={{ once: true, amount: 0.2 }} className="mt-16 flex flex-col items-start justify-between gap-6 rounded-lg bg-ink p-8 text-white sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight">Tu hésites encore ?</h2>
            <p className="mt-2 max-w-md text-sm text-white/75">Parcours le catalogue complet, tous domaines confondus.</p>
          </div>
          <Button asChild variant="accent" size="lg"><Link to="/formations">Toutes les formations <ArrowRight /></Link></Button>
        </Reveal>
      </main>
    </div>
  );
}
