import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, UserRound } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LOGO_SRC } from "@/lib/site";
import { isEnglishPath, languagePages } from "@/lib/languages";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
const navLinks = [
  {
    href: "/",
    label: "Inicio",
    isRoute: true,
  },
  {
    href: "/actividades",
    label: "Actividades",
    isRoute: true,
  },
  {
    href: "/calendario",
    label: "Calendario",
    isRoute: true,
  },
  {
    href: "/vertigo-sapiens",
    label: "Vértigo Sapiens",
    isRoute: true,
  },
  {
    href: "/blog",
    label: "Blog",
    isRoute: true,
  },
  {
    href: "/quienes-somos",
    label: "Quiénes Somos",
    isRoute: true,
  },
  {
    href: "/contacto",
    label: "Contacto",
    isRoute: true,
  },
];
// Resaltado de cada apartado de la cabecera al pasar el cursor (y también al
// navegar con teclado): pastilla con tinte de la marca, texto en color
// principal y subrayado que crece desde el centro.
const navItemClass =
  "group/nav relative inline-flex items-center whitespace-nowrap rounded-full px-2 py-2 text-xs font-medium uppercase tracking-wider text-foreground/80 transition-all duration-300 hover:bg-primary/15 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary 2xl:px-2.5 2xl:text-sm";
const navItemMobileClass =
  "group/nav relative flex items-center whitespace-nowrap rounded-xl px-3 py-2.5 font-medium uppercase tracking-wider text-foreground/80 transition-all duration-300 hover:bg-primary/15 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const navItemUnderlineClass =
  "pointer-events-none absolute inset-x-3 -bottom-0.5 h-0.5 origin-center scale-x-0 rounded-full bg-primary transition-transform duration-300 group-hover/nav:scale-x-100 group-focus-visible/nav:scale-x-100";
export function Navbar() {
  const { pathname } = useLocation();
  const english = isEnglishPath(pathname);
  const links = english ? languagePages.map((page) => ({ href: page.en, label: page.label, isRoute: true })) : navLinks;
  const home = english ? '/en' : '/';
  const contact = english ? '/en/contact' : '/contacto';
  const [isScrolled, setIsScrolled] = useState(false);
  const [isNearTop, setIsNearTop] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const autoHideEnabled = useRef(false);
  // Escritorio: la cabecera se oculta al hacer scroll y reaparece cuando
  // el ratón se acerca a la parte superior de la página.
  // Móvil y tablet: se oculta al hacer scroll hacia abajo y reaparece al
  // hacer scroll hacia arriba.
  const [scrollingUp, setScrollingUp] = useState(false);
  const isHidden =
    isScrolled && !isMobileMenuOpen && (autoHideEnabled.current ? !isNearTop : !scrollingUp);
  const lastScrollY = useRef(0);
  useEffect(() => {
    const media = window.matchMedia("(pointer: fine)");
    const updatePointer = () => {
      autoHideEnabled.current = media.matches;
    };
    updatePointer();
    media.addEventListener("change", updatePointer);
    const handleScroll = () => {
      const currentY = window.scrollY;
      setIsScrolled(currentY > 50);
      setScrollingUp(currentY < lastScrollY.current);
      lastScrollY.current = currentY;
    };
    const handleMouse = (event: MouseEvent) => {
      if (!autoHideEnabled.current) return;
      setIsNearTop(event.clientY <= 70);
    };
    window.addEventListener("scroll", handleScroll);
    window.addEventListener("mousemove", handleMouse);
    return () => {
      media.removeEventListener("change", updatePointer);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("mousemove", handleMouse);
    };
  }, []);
  return (
    <motion.header
      initial={{
        y: -100,
      }}
      animate={{
        y: isHidden ? "-100%" : 0,
        opacity: isHidden ? 0 : 1,
      }}
      transition={{
        duration: 0.35,
        ease: "easeOut",
      }}
      className={`fixed top-0 left-0 right-0 z-50 bg-transparent transition-all duration-300 [text-shadow:0_1px_3px_rgba(0,0,0,0.9),0_0_14px_rgba(0,0,0,0.75)] ${isScrolled ? "py-2" : "py-4"}`}
    >
      {/* Degradado suave sobre la altura de la barra: la cabecera sigue transparente */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/85 via-background/45 to-transparent"
      />
      <div className="container mx-auto px-4">
        <nav className="flex items-center justify-between">
          {/* En móvil y tablet, el logo se centra: este hueco equilibra el
              ancho del botón de menú para que quede exactamente en el medio. */}
          <div className="shrink-0 xl:hidden"><LanguageSwitcher onChange={() => setIsMobileMenuOpen(false)} /></div>
          {/* Logo */}
          <Link
            to={home}
            className="group flex w-36 min-w-0 shrink-0 items-center sm:w-48 md:w-56 xl:w-44 2xl:w-56 2xl:pl-6"
            onClick={() => {
              window.scrollTo({
                top: 0,
                behavior: "smooth",
              });
            }}
          >
            <img
              src={LOGO_SRC}
              alt="Naturaleza Sin Límites"
              loading="eager"
              decoding="async"
              width={1407}
              height={962}
              className="aspect-[1407/962] h-auto w-full object-contain transition-all duration-300 group-hover:scale-110 group-hover:brightness-110"
            />
          </Link>

          {/* Desktop Navigation */}
          <ul className="hidden xl:flex items-center gap-0.5 2xl:gap-1">
            {links.map((link) => (
              <li key={link.href}>
                {link.isRoute ? (
                  <Link
                    to={link.href}
                    onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                    className={navItemClass}
                  >
                    {link.label}
                    <span aria-hidden="true" className={navItemUnderlineClass} />
                  </Link>
                ) : (
                  <a
                    href={link.href}
                    className={navItemClass}
                  >
                    {link.label}
                    <span aria-hidden="true" className={navItemUnderlineClass} />
                  </a>
                )}
              </li>
            ))}
          </ul>

          {/* Acceso voluntario de cliente, separado del acceso de gestión. */}
          <div className="hidden xl:flex shrink-0 items-center gap-1 2xl:gap-2">
            <LanguageSwitcher />
            {!english && <Link to="/mi-cuenta" aria-label="Mi cuenta" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-2 text-sm font-medium text-foreground/80 transition-all duration-300 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <UserRound className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Mi cuenta</span>
            </Link>}
            <Button variant="hero" size="default" asChild>
              <Link to={contact} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
                {english ? 'Enquire now' : '¡Reserva Ahora!'}
              </Link>
            </Button>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="xl:hidden min-h-11 min-w-11 shrink-0 rounded-full p-2 text-foreground transition-all duration-300 hover:bg-primary/15 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={english ? (isMobileMenuOpen ? 'Close menu' : 'Open menu') : (isMobileMenuOpen ? "Cerrar menú" : "Abrir menú")}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-navigation"
          >
            {isMobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </nav>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            id="mobile-navigation"
            initial={{
              opacity: 0,
              height: 0,
            }}
            animate={{
              opacity: 1,
              height: "auto",
            }}
            exit={{
              opacity: 0,
              height: 0,
            }}
            transition={{
              duration: 0.3,
            }}
            className="xl:hidden bg-background/98 backdrop-blur-lg border-t border-border"
          >
            <div className="container mx-auto px-4 py-6">
              <ul className="flex flex-col gap-4">
                {links.map((link) => (
                  <li key={link.href}>
                    {link.isRoute ? (
                      <Link
                        to={link.href}
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={navItemMobileClass}
                      >
                        {link.label}
                        <span aria-hidden="true" className={navItemUnderlineClass} />
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className={navItemMobileClass}
                      >
                        {link.label}
                        <span aria-hidden="true" className={navItemUnderlineClass} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              {!english && <div className="mt-6 border-t border-border pt-4">
                <Link to="/mi-cuenta" onClick={() => setIsMobileMenuOpen(false)} className={`${navItemMobileClass} gap-2`}>
                  <UserRound className="h-5 w-5 text-primary" aria-hidden="true" />Mi cuenta
                </Link>
              </div>}
              <div className="mt-3 pt-3 border-t border-border">
                <Button variant="hero" size="lg" className="w-full" asChild>
                  <Link
                    to={contact}
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    {english ? 'Enquire now' : '¡Reserva Ahora!'}
                  </Link>
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
