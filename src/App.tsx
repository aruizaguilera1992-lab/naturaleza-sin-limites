import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { CookieConsentProvider } from "./context/CookieConsentContext";
import { CookieBanner } from "./components/CookieBanner";
import { CookiePreferencesModal } from "./components/CookiePreferencesModal";
import { AnalyticsLoader } from "./components/AnalyticsLoader";
import { AuthRedirectHandler } from "@/components/auth/AuthRedirectHandler";
import Index from "./pages/Index";
import Actividades from "./pages/Actividades";
import Calendario from "./pages/Calendario";
import Barranquismo from "./pages/Barranquismo";
import Escalada from "./pages/Escalada";
import ViasFerratas from "./pages/ViasFerratas";
import Espeleologia from "./pages/Espeleologia";
import LevelOfferPage from "./pages/LevelOfferPage";
import LevelRoutePage from "./pages/LevelRoutePage";
import FichaPrivada from "./pages/FichaPrivada";
import DossierActividad from "./pages/DossierActividad";
import VertigoSapiensPage from "./pages/VertigoSapiensPage";
import QuienesSomos from "./pages/QuienesSomos";
import Contacto from "./pages/Contacto";
import Blog from "./pages/Blog";
import BlogPost from "./pages/BlogPost";
import Privacidad from "./pages/Privacidad";
import Terminos from "./pages/Terminos";
import Cookies from "./pages/Cookies";
import Login from "./pages/Login";
import OAuthConsent from "./pages/OAuthConsent";
import Admin from "./pages/Admin";
import Pago from "./pages/Pago";
import Contratar from "./pages/Contratar";
import Gracias from "./pages/Gracias";
import ReservarActividad from "./pages/ReservarActividad";
import MiSuscripcion from "./pages/MiSuscripcion";
import MiCuenta from "./pages/MiCuenta";
import ActivityProfilePage from "./pages/ActivityProfilePage";
import NotFound from "./pages/NotFound";
import NewsletterAccion from "./pages/NewsletterAccion";
import EnglishPage from "./pages/EnglishPage";
import PublicBookingRedirect from "./pages/PublicBookingRedirect";
import { EnglishLayout } from "./components/EnglishLayout";


const queryClient = new QueryClient();

// Al cambiar de página, vuelve arriba del todo. Si la URL lleva ancla
// (p. ej. /espeleologia#experiencias), no se toca el scroll: lo gestiona la página.
function ScrollToTopOnRouteChange() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <CookieConsentProvider>
          <Toaster />
          <Sonner />
          <AnalyticsLoader />
          <BrowserRouter>
            <ScrollToTopOnRouteChange />
            <CookieBanner />
            <CookiePreferencesModal />
            <AuthRedirectHandler>
            <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/en" element={<EnglishLayout />}>
              <Route index element={<EnglishPage page="home" />} />
              <Route path="canyoning" element={<EnglishPage page="canyoning" />} />
              <Route path="via-ferratas" element={<EnglishPage page="ferratas" />} />
              <Route path="caving" element={<EnglishPage page="caving" />} />
              <Route path="contact" element={<EnglishPage page="contact" />} />
            </Route>
            <Route path="/newsletter" element={<NewsletterAccion />} />
            <Route path="/actividades" element={<Actividades />} />
            <Route path="/calendario" element={<Calendario />} />
            <Route path="/actividades/:category/:slug" element={<ActivityProfilePage />} />
            <Route path="/barranquismo" element={<Barranquismo />} />
            <Route path="/escalada" element={<Escalada />} />
            <Route path="/vias-ferratas" element={<ViasFerratas />} />
            <Route path="/ficha/:token" element={<FichaPrivada />} />
            <Route path="/dossier/:token" element={<DossierActividad />} />
            <Route path="/niveles/:id" element={<LevelOfferPage />} />
            <Route path="/niveles/:id/recorridos/:routeId" element={<LevelRoutePage />} />
            <Route path="/espeleologia" element={<Espeleologia />} />
            <Route path="/vertigo-sapiens" element={<VertigoSapiensPage />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/quienes-somos" element={<QuienesSomos />} />
            <Route path="/contacto" element={<Contacto />} />
            <Route path="/privacidad" element={<Privacidad />} />
            <Route path="/terminos" element={<Terminos />} />
            <Route path="/cookies" element={<Cookies />} />
            <Route path="/login" element={<Login />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/pago/:token" element={<Pago />} />
            <Route path="/contratar/:priceId" element={<Contratar />} />
            <Route path="/gracias" element={<Gracias />} />
            <Route path="/r/:id" element={<PublicBookingRedirect />} />
            <Route path="/reservar/:category/:slug" element={<ReservarActividad />} />
            <Route path="/mi-suscripcion/:token" element={<MiSuscripcion />} />
            <Route path="/mi-cuenta" element={<MiCuenta />} />
            <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />

            <Route path="*" element={<NotFound />} />
            </Routes>
            </AuthRedirectHandler>
          </BrowserRouter>
        </CookieConsentProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
