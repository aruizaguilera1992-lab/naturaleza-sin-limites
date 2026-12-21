import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, GraduationCap, ShieldCheck } from 'lucide-react';
import { HeroYoutubeBackground } from '@/components/HeroYoutubeBackground';


const HERO_DESCRIPTION_FULL =
  'Descubre y explora los lugares más exclusivos de la costa del Sol. Aventura y experiencias únicas, grupos reducidos, naturaleza en estado puro y recuerdos que se quedan contigo';

// Frases rotativas de la descripción; la primera lleva su tamaño propio (más larga).
const HERO_PHRASES: { text: string; big?: boolean }[] = [
  { text: 'Descubre y explora los lugares más exclusivos de la costa del Sol' },
  { text: 'Aventura y experiencias únicas', big: true },
  { text: 'Grupos reducidos', big: true },
  { text: 'Naturaleza en estado puro', big: true },
  { text: 'Recuerdos que se quedan contigo', big: true },
];

const PHRASE_HOLD_MS = 3400;

export function HeroSection({ language = 'es' }: { language?: 'es' | 'en' }) {
  const english = language === 'en';
  const phrases = english ? [
    { text: 'Discover the outdoors in Malaga and the Costa del Sol' },
    { text: 'Adventure and unforgettable experiences', big: true },
    { text: 'Small groups', big: true },
    { text: 'Nature at its best', big: true },
    { text: 'Memories that stay with you', big: true },
  ] : HERO_PHRASES;
  const description = english ? phrases.map(p => p.text).join('. ') : HERO_DESCRIPTION_FULL;
  const [reduceMotion, setReduceMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [phraseIndex, setPhraseIndex] = useState(0);

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReduceMotion(motionPreference.matches);

    motionPreference.addEventListener('change', updatePreference);
    return () => motionPreference.removeEventListener('change', updatePreference);
  }, []);

  // Rotación de frases del subtítulo (se desactiva con prefers-reduced-motion).
  useEffect(() => {
    if (reduceMotion) return;
    const interval = window.setInterval(() => {
      setPhraseIndex((current) => (current + 1) % HERO_PHRASES.length);
    }, PHRASE_HOLD_MS);
    return () => window.clearInterval(interval);
  }, [reduceMotion]);

  return <section id="inicio" style={reduceMotion ? undefined : { background: 'hsl(0 0% 0%)' }} className="homepage-hero relative min-h-[620px] lg:min-h-[88vh] flex items-center justify-center overflow-hidden">
      {/* Vídeo aleatorio del canal oficial (desde su segundo destacado); fondo negro hasta que empieza. */}
      {!reduceMotion && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true" style={{ background: 'hsl(0 0% 0%)' }}>
          <HeroYoutubeBackground />
        </div>
      )}
      <div className="homepage-hero-overlay absolute inset-0 z-[1]" />

      {/* Content */}
      <div className="relative z-10 container mx-auto px-4 pt-40 md:pt-44 pb-12 text-center">
        <motion.div initial={{
        opacity: 0,
        y: 30
      }} animate={{
        opacity: 1,
        y: 0
      }} transition={{
        duration: 0.8
      }} className="max-w-4xl mx-auto">
          {/* Main Heading */}
          <motion.h1 initial={{
          opacity: 0,
          y: 20
        }} animate={{
          opacity: 1,
          y: 0
        }} transition={{
          delay: 0.3,
          duration: 0.6
        }} className="text-hero font-heading mb-6 sr-only lg:not-sr-only">
            Naturaleza Sin Límites
            <span className="block text-gradient mt-2">
              {english ? 'Live the Adventure' : 'Vive la Aventura'}
            </span>
          </motion.h1>

          {/* Subtitle — frases rotativas (texto completo para buscadores/lectores de pantalla) */}
          <motion.div initial={{
          opacity: 0,
          y: 20
        }} animate={{
          opacity: 1,
          y: 0
        }} transition={{
          delay: 0.5,
          duration: 0.6
        }} className="mb-6">
            {reduceMotion ? (
              <p className="text-hero-sub text-foreground/80 max-w-2xl mx-auto">
                {description}
              </p>
            ) : (
              <>
                <p className="sr-only">{description}</p>
                <div aria-hidden="true" className="max-w-2xl mx-auto grid min-h-[7.5rem] sm:min-h-[5.5rem] md:min-h-[4.5rem] place-items-center">
                  <AnimatePresence mode="sync">
                    <motion.span
                      key={phraseIndex}
                      initial={{ opacity: 0, scale: 0.94, filter: 'blur(6px)' }}
                      animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, scale: 1.04, filter: 'blur(6px)' }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                      className={`col-start-1 row-start-1 block font-heading leading-tight text-foreground/95 will-change-transform ${
                        phrases[phraseIndex].big
                          ? 'text-3xl sm:text-4xl md:text-5xl'
                          : 'text-xl sm:text-2xl md:text-3xl'
                      }`}
                    >
                      {phrases[phraseIndex].text}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </>
            )}
          </motion.div>


          {/* Trust Badges */}
          <motion.div initial={{
          opacity: 0,
          y: 16
        }} animate={{
          opacity: 1,
          y: 0
        }} transition={{
          delay: 1,
          duration: 0.6
        }} className="mt-16 flex justify-center">
            <TrustBadgeTicker reduceMotion={reduceMotion} english={english} />
          </motion.div>
        </motion.div>
      </div>

    </section>;
}

const TRUST_BADGES = [
  { text: 'Formación técnica en montaña', icon: GraduationCap },
  { text: 'Pasión por la aventura', icon: Flame },
  { text: 'Compromiso con la seguridad', icon: ShieldCheck },
];

function TrustBadgeTicker({ reduceMotion, english }: { reduceMotion: boolean; english: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIndex((i) => (i + 1) % TRUST_BADGES.length), 3000);
    return () => window.clearInterval(id);
  }, []);
  const { text: originalText, icon: Icon } = TRUST_BADGES[index];
  const text = english ? ['Technical mountain training', 'A passion for adventure', 'Committed to safety'][index] : originalText;
  return (
    <div className="relative w-full max-w-sm overflow-hidden" aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={text}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 80 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -80 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="flex items-center justify-center gap-3 rounded-xl bg-secondary/80 border-l-4 border-primary px-4 py-3 shadow-lg shadow-black/20"
        >
          <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-heading text-sm font-semibold tracking-tight text-foreground/90 sm:text-base">{text}</span>
        </motion.div>
      </AnimatePresence>
      <div className="mt-3 flex justify-center gap-2" aria-hidden="true">
        {TRUST_BADGES.map((b, i) => (
          <span key={b.text} className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-6 bg-primary' : 'w-1.5 bg-foreground/30'}`} />
        ))}
      </div>
    </div>
  );
}
