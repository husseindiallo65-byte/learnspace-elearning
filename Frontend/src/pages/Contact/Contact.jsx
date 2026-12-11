import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, LogIn, Mail, Send } from "lucide-react";
import { getSiteSettings } from "../../utils/adminSettings.js";
import { Button } from "@/components/ui/button.jsx";
import { Input } from "@/components/ui/input.jsx";
import { Textarea } from "@/components/ui/textarea.jsx";
import { Label } from "@/components/ui/label.jsx";
import { Reveal } from "../Home/Home.jsx";
import bannerImage from "../../assets/contact-banner.jpg";
import "../Home/landing.css";

const shortcuts = [
  { to: "/formations", label: "Parcourir les formations", hint: "Trouve le cours qui te convient", icon: BookOpen },
  { to: "/connexion", label: "Accéder à mon espace", hint: "Connexion et suivi de progression", icon: LogIn },
];

export default function Contact() {
  const [notice, setNotice] = useState("");
  const siteSettings = getSiteSettings();

  const handleSubmit = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const subject = `Message ${siteSettings.name} de ${data.get("nom")}`;
    const body = `Nom : ${data.get("nom")}\nE-mail : ${data.get("email")}\n\nMessage :\n${data.get("message")}`;
    setNotice("Ton application de messagerie va s’ouvrir pour envoyer le message.");
    window.location.href = `mailto:${siteSettings.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="landing-root min-h-screen overflow-x-clip bg-background">
      <header className="relative isolate overflow-hidden bg-ink text-white">
        <img src={bannerImage} alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full object-cover object-[center_40%]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/90 via-ink/70 to-ink/30" aria-hidden="true" />
        <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 md:py-24">
          <nav aria-label="Fil d’Ariane" className="mb-6 text-sm font-medium text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.6)]">
            <Link to="/" className="underline-offset-4 hover:underline">Accueil</Link> <span aria-hidden="true">/</span> <span>Contact</span>
          </nav>
          <Reveal as="h1" className="max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Une question ? <span className="text-primary">Écrivons-nous.</span>
          </Reveal>
          <Reveal as="p" delay={0.1} className="mt-5 max-w-xl text-base leading-relaxed text-white/80">
            Une question sur une formation, ton espace ou ton certificat ? Envoie-nous un message.
          </Reveal>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 md:py-20">
        <div className="grid gap-8 lg:grid-cols-12">
          <Reveal as="form" onSubmit={handleSubmit} className="flex flex-col gap-5 rounded-lg border border-border bg-background p-6 sm:p-10 lg:col-span-7">
            <h2 className="font-display text-xl font-extrabold tracking-tight">Envoie-nous un message</h2>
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
              <Textarea id="contact-message" name="message" rows={7} placeholder="Écris ton message ici" required />
            </div>
            {notice && <p role="status" className="rounded-md bg-primary-soft px-4 py-3 text-sm font-medium">{notice}</p>}
            <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start"><Send /> Envoyer le message</Button>
          </Reveal>

          <Reveal variant="right" delay={0.1} className="flex flex-col gap-6 lg:col-span-5">
            <div className="rounded-lg bg-secondary p-6 sm:p-8">
              <p className="font-display text-sm font-bold text-primary-deep">Écris-nous directement</p>
              <a href={`mailto:${siteSettings.supportEmail}`} className="group mt-4 flex items-center gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-md bg-ink text-white"><Mail className="size-5" aria-hidden="true" /></span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">E-mail</span>
                  <span className="block break-all font-semibold group-hover:underline">{siteSettings.supportEmail}</span>
                </span>
              </a>
              <p className="mt-5 border-t border-border pt-5 text-sm leading-relaxed">
                Le bouton d’envoi ouvre ton application de messagerie avec le message déjà rédigé.
              </p>
            </div>

            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {shortcuts.map(({ to, label, hint, icon: Icon }) => (
                <li key={to}>
                  <Link to={to} className="group flex items-center gap-4 p-5 transition-colors hover:bg-secondary">
                    <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-deep"><Icon className="size-5" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{label}</span>
                      <span className="block text-sm text-muted-foreground">{hint}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </main>
    </div>
  );
}
