import { Link, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Mail, Phone, MapPin, MessageCircle, LockKeyhole } from "lucide-react";
import { LOGO_SRC } from "@/lib/site";
import { isEnglishPath, languagePages } from "@/lib/languages";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useCookieConsent } from "@/context/CookieConsentContext";

const navLinks = [
  { href: "/actividades", label: "Actividades" },
  { href: "/vertigo-sapiens", label: "Vértigo Sapiens" },
  { href: "/blog", label: "Blog" },
  { href: "/quienes-somos", label: "Sobre Nosotros" },
  { href: "/contacto", label: "Contacto" },
];

const activities = [
  { href: "/barranquismo", label: "Barranquismo" },
  { href: "/escalada", label: "Iniciación a la escalada" },
  { href: "/vias-ferratas", label: "Vías Ferratas" },
  { href: "/espeleologia", label: "Espeleología" },
];

const socialLinks = [
  {
    href: "https://wa.me/34685609542?text=%C2%A1Hola!%20Quiero%20informaci%C3%B3n%20sobre%20vuestras%20actividades.",
    icon: MessageCircle,
    label: "WhatsApp",
  },
  { href: "mailto:naturaleza.s.limites@gmail.com", icon: Mail, label: "Email" },
];

export function Footer() {
  const navigate = useNavigate();
  const location = useLocation();
  const english = isEnglishPath(location.pathname);
  const home = english ? "/en" : "/";
  const links = english ? languagePages.map(p => ({ href: p.en, label: p.label })) : navLinks;
  const activityLinks = english ? links.slice(1, 4) : activities;
  const { openPreferences } = useCookieConsent();
  const [registry, setRegistry] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from("business_settings")
      .select("tourism_registry")
      .maybeSingle()
      .then(({ data }) => {
        if (active) setRegistry(data?.tourism_registry?.trim() || null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleNavClick = (href: string) => {
    if (href.startsWith("/#")) {
      const sectionId = href.substring(2);
      if (location.pathname === "/") {
        // Already on home page, just scroll
        const element = document.getElementById(sectionId);
        if (element) {
          element.scrollIntoView({ behavior: "smooth" });
        }
      } else {
        // Navigate to home then scroll
        navigate("/");
        setTimeout(() => {
          const element = document.getElementById(sectionId);
          if (element) {
            element.scrollIntoView({ behavior: "smooth" });
          }
        }, 100);
      }
    }
  };

  const handleLogoClick = () => {
    if (location.pathname === home) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      navigate(home);
    }
  };

  return (
    <footer className="bg-adventure-dark border-t border-border">
      <div className="container mx-auto px-4 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
          {/* Brand Column */}
          <div>
            <button onClick={handleLogoClick} className="inline-block mb-6 cursor-pointer">
              <img
                src={LOGO_SRC}
                alt="Naturaleza Sin Límites"
                loading="lazy"
                decoding="async"
                className="h-24 w-auto"
              />
            </button>
            <p className="text-muted-foreground text-sm leading-relaxed mb-6">
              {english ? "Guided adventure sports and training in Malaga. A passion for adventure and a commitment to safety." : <>Proyecto de guiado y entrenamiento en deportes de aventura en Málaga. Pasión por la aventura, compromiso con la seguridad.</>}
            </p>
            <div className="flex gap-4">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={english && social.label === "WhatsApp" ? `https://wa.me/34685609542?text=${encodeURIComponent("Hi! I would like information about your adventure activities in Malaga.")}` : social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 bg-muted rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                  aria-label={social.label}
                >
                  <social.icon className="h-5 w-5" />
                </a>
              ))}
            </div>
          </div>

          {/* Navigation */}
          <div>
            <h4 className="font-heading font-semibold text-foreground mb-4">{english ? 'Explore' : 'Navegación'}</h4>
            <ul className="space-y-3">
              {links.map((link) => (
                <li key={link.href}>
                  {link.href.startsWith("/#") ? (
                    <button
                      onClick={() => handleNavClick(link.href)}
                      className="text-muted-foreground hover:text-primary transition-colors text-sm text-left"
                    >
                      {link.label}
                    </button>
                  ) : (
                    <Link
                      to={link.href}
                      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                      className="text-muted-foreground hover:text-primary transition-colors text-sm"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Activities */}
          <div>
            <h4 className="font-heading font-semibold text-foreground mb-4">{english ? 'Activities' : 'Actividades'}</h4>
            <ul className="space-y-3">
              {activityLinks.map((activity) => (
                <li key={activity.label}>
                  <Link
                    to={activity.href}
                    className="text-muted-foreground hover:text-primary transition-colors text-sm"
                  >
                    {activity.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="font-heading font-semibold text-foreground mb-4">{english ? 'Contact' : 'Contacto'}</h4>
            <ul className="space-y-4">
              <li className="flex items-start gap-3">
                <Mail className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                <a
                  href="mailto:naturaleza.s.limites@gmail.com"
                  className="text-muted-foreground hover:text-primary transition-colors text-sm min-w-0 [overflow-wrap:anywhere]"
                >
                  naturaleza.s.limites@gmail.com
                </a>
              </li>
              <li className="flex items-start gap-3">
                <Phone className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                <a
                  href="tel:+34685609542"
                  className="text-muted-foreground hover:text-primary transition-colors text-sm"
                >
                  +34 685 60 95 42
                </a>
              </li>
              <li className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                <span className="text-muted-foreground text-sm">{english ? 'Malaga, Andalusia, Spain' : 'Málaga, Andalucía, España'}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-8 border-t border-border">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="text-center md:text-left">
              <div className="mb-4"><LanguageSwitcher /></div>
              <p className="text-muted-foreground text-sm">{english ? "© 2026 Naturaleza Sin Límites — Sustainable adventure tourism and functional training" : "© 2026 Naturaleza Sin Límites - Turismo activo sostenible y entrenamiento funcional en deportes de aventura"}</p>
              {registry && (
                <p className="text-muted-foreground text-xs mt-1">
                  {english ? "Andalusian adventure tourism register: " : "Registro de Turismo Activo de Andalucía: "}{registry}
                </p>
              )}
              <div className="mt-4 flex flex-col items-center gap-3 md:items-start">
                <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">
                  {english ? "Project funded by the Instituto Andaluz de la Juventud (Junta de Andalucía) through its youth entrepreneurship grants, " : "Proyecto financiado por el Instituto Andaluz de la Juventud (Junta de Andalucía) a través de las ayudas al emprendimiento juvenil, "}
                  <a
                    href="https://www.juntadeandalucia.es/servicios/sede/tramites/procedimientos/detalle/8577.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {english ? "Innovactiva programme" : "Programa «Innovactiva»"}
                  </a>
                  .
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 md:justify-start">
                  <img
                    src="/images/junta_innovactiva.png"
                    alt="Programa Innovactiva 2026. Apoyo a la iniciativa empresarial joven en Andalucía"
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-auto max-w-full rounded-lg bg-white p-2"
                  />
                  <img
                    src="/images/instituto_andaluz_juventud.png"
                    alt="Instituto Andaluz de la Juventud. Consejería de Empleo, Formación y Trabajo Autónomo"
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-auto max-w-full rounded-lg bg-white p-2"
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <Link to="/privacidad" className="hover:text-primary transition-colors">
                {english ? 'Privacy policy (Spanish)' : 'Política de Privacidad'}
              </Link>
              <Link to="/terminos" className="hover:text-primary transition-colors">
                {english ? 'Terms and conditions (Spanish)' : 'Términos y Condiciones'}
              </Link>
              <Link to="/cookies" className="hover:text-primary transition-colors">
                {english ? 'Cookie policy (Spanish)' : 'Política de Cookies'}
              </Link>
              <button onClick={openPreferences} className="hover:text-primary transition-colors">
                {english ? 'Cookie settings' : 'Configurar cookies'}
              </button>
              <Link to="/login?next=/admin" aria-label="Acceso a gestión" className="inline-flex min-h-11 items-center gap-2 rounded-md px-1 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <LockKeyhole aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
