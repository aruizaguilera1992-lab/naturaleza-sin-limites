import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Calendar, ChevronLeft, ChevronRight, Clock, FileText, Maximize2, Minimize2, User } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BlogPost, categoryLabels, categoryColors } from '@/data/blogPosts';
import { BlogArticleContent } from '@/components/blog/BlogArticleContent';
import { splitBlogSlides } from '@/lib/blogSlides';
import { cn } from '@/lib/utils';
import { videoForThumbnail } from '@/data/youtubeVideos';
import { YoutubeLitePlayer } from '@/components/YoutubeLitePlayer';

interface Props {
  post: BlogPost;
  onTextMode?: () => void;
  preview?: boolean;
}

function readHash(total: number) {
  const n = parseInt(window.location.hash.replace('#', ''), 10);
  return Number.isFinite(n) && n >= 1 && n <= total ? n - 1 : 0;
}

export function BlogPresentation({ post, onTextMode, preview = false }: Props) {
  const sections = useMemo(() => splitBlogSlides(post.content), [post.content]);
  const total = sections.length + 2;
  const [index, setIndex] = useState(() => (preview ? 0 : readHash(total)));
  const [dir, setDir] = useState(1);
  const [full, setFull] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const reduce = useReducedMotion();

  const go = useCallback((n: number) => {
    const next = Math.max(0, Math.min(total - 1, n));
    setIndex((cur) => { setDir(next >= cur ? 1 : -1); return next; });
  }, [total]);

  useEffect(() => {
    if (preview) return;
    history.replaceState(null, '', index === 0 ? window.location.pathname + window.location.search : `#${index + 1}`);
  }, [index, preview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(index + 1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(index - 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, index]);

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current?.requestFullscreen?.();
  };

  const slideTitle = (i: number) =>
    i === 0 ? 'Portada' : i === total - 1 ? 'Sigue explorando' : sections[i - 1].title ?? 'Introducción';

  const renderSlide = (i: number) => {
    if (i === 0) {
      return (
        <div className="relative h-full w-full">
          <img src={post.featuredImage} alt={post.title} className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/10" />
          <div className="relative flex h-full flex-col justify-end p-6 sm:p-10 md:p-16">
            <Badge className={`${categoryColors[post.category]} mb-4 w-fit`}>{categoryLabels[post.category]}</Badge>
            <h1 className="max-w-4xl font-heading text-3xl font-extrabold leading-tight text-foreground sm:text-5xl md:text-6xl">{post.title}</h1>
            <p className="mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">{post.excerpt}</p>
            <div className="mt-6 flex flex-wrap items-center gap-4 text-sm text-muted-foreground sm:text-base">
              <span className="flex items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-primary/10">
                  {post.author.avatar ? <img src={post.author.avatar} alt={post.author.name} className="h-full w-full object-cover" /> : <User className="h-5 w-5 text-primary" />}
                </span>
                <span className="font-medium text-foreground">{post.author.name}</span>
              </span>
              <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" />{format(new Date(post.publishedAt), "d 'de' MMMM, yyyy", { locale: es })}</span>
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{post.readTime} min de lectura</span>
            </div>
            <Button onClick={() => go(1)} className="mt-8 w-fit transition-all duration-300 active:scale-95">
              Empezar <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </div>
      );
    }
    if (i === total - 1) {
      return (
        <div className="slide-scroll flex h-full flex-col items-center justify-center gap-6 overflow-y-auto p-6 text-center sm:p-12">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary">Fin del artículo</p>
          <h2 className="max-w-3xl font-heading text-3xl font-extrabold text-foreground sm:text-5xl">¿Te animas a vivirlo?</h2>
          <div className="flex items-center gap-3">
            <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-primary/10">
              {post.author.avatar ? <img src={post.author.avatar} alt={post.author.name} className="h-full w-full object-cover" /> : <User className="h-6 w-6 text-primary" />}
            </span>
            <span className="text-left"><span className="block font-semibold text-foreground">{post.author.name}</span><span className="text-sm text-muted-foreground">Autor del artículo</span></span>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild className="transition-all duration-300 active:scale-95"><Link to="/calendario">Ver próximas salidas</Link></Button>
            <Button variant="outline" onClick={() => go(0)} className="transition-all duration-300 active:scale-95">Volver al inicio</Button>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {post.tags.map((t) => <span key={t} className="rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">#{t}</span>)}
          </div>
        </div>
      );
    }
    const s = sections[i - 1];
    const video = s.image ? videoForThumbnail(s.image.src) : undefined;
    return (
      <div className={cn('grid h-full', s.image ? 'grid-rows-[38%_1fr] md:grid-cols-2 md:grid-rows-1' : 'grid-cols-1')}>
        {s.image && video ? (
          <figure className="flex min-h-0 flex-col justify-center gap-2 bg-background/60 p-4 sm:p-6">
            <YoutubeLitePlayer video={video} active={i === index} />
            {s.image.alt && <figcaption className="text-center text-xs italic text-muted-foreground">{s.image.alt}</figcaption>}
          </figure>
        ) : s.image && (
          <figure className="relative min-h-0 overflow-hidden">
            <img src={s.image.src} alt={s.image.alt} loading="lazy" className="h-full w-full object-cover" />
            {s.image.alt && <figcaption className="absolute bottom-0 left-0 right-0 bg-background/70 px-4 py-2 text-xs italic text-muted-foreground">{s.image.alt}</figcaption>}
          </figure>
        )}
        <div className="slide-scroll min-h-0 overflow-y-auto p-6 sm:p-10 md:p-14">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-primary">{String(i).padStart(2, '0')}</p>
          <h2 className="mb-6 font-heading text-2xl font-extrabold leading-tight text-foreground sm:text-4xl">{s.title ?? 'Introducción'}</h2>
          <div className={cn('max-w-3xl', !s.image && 'max-w-4xl')} style={{ fontSize: '17px', lineHeight: '1.7' }}>
            <BlogArticleContent post={post} fragment={s.body} active={i === index} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      ref={rootRef}
      aria-roledescription="presentación"
      aria-label={post.title}
      className={cn('relative mx-auto flex flex-col bg-background', full ? 'h-screen w-screen' : 'container max-w-6xl px-0 sm:px-4')}
    >
      <div
        className={cn('relative overflow-hidden border-border bg-card shadow-2xl', full ? 'flex-1' : 'h-[78svh] min-h-[520px] sm:rounded-2xl sm:border')}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
        }}
      >
        {Array.from({ length: total }, (_, i) => (
          <motion.div
            key={i}
            role="group"
            aria-roledescription="diapositiva"
            aria-label={`${i + 1} de ${total}: ${slideTitle(i)}`}
            aria-hidden={i !== index}
            initial={false}
            animate={i === index
              ? { opacity: 1, x: 0 }
              : { opacity: 0, x: reduce ? 0 : (i < index ? -60 : 60) }}
            transition={{ duration: reduce ? 0 : 0.45, ease: 'easeOut' }}
            className={cn('absolute inset-0', i !== index && 'pointer-events-none')}
          >
            {renderSlide(i)}
          </motion.div>
        ))}
        <div className="absolute left-0 right-0 top-0 h-1 bg-muted/40">
          <motion.div className="h-full bg-primary" animate={{ width: `${((index + 1) / total) * 100}%` }} transition={{ duration: 0.3 }} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-0">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Diapositiva anterior" disabled={index === 0} onClick={() => go(index - 1)} className="transition-all duration-300 active:scale-95"><ChevronLeft className="h-5 w-5" /></Button>
          <span className="min-w-[4rem] text-center text-sm font-semibold tabular-nums text-foreground" aria-live="polite">{index + 1} / {total}</span>
          <Button size="icon" aria-label="Diapositiva siguiente" disabled={index === total - 1} onClick={() => go(index + 1)} className="transition-all duration-300 active:scale-95"><ChevronRight className="h-5 w-5" /></Button>
        </div>
        <div className="order-last flex w-full justify-center gap-1.5 sm:order-none sm:w-auto">
          {Array.from({ length: total }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ir a la diapositiva ${i + 1}: ${slideTitle(i)}`}
              aria-current={i === index}
              onClick={() => go(i)}
              className={cn('h-2.5 rounded-full transition-all duration-300', i === index ? 'w-7 bg-primary' : 'w-2.5 bg-muted-foreground/40 hover:bg-muted-foreground')}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          {onTextMode && <Button variant="ghost" size="sm" onClick={onTextMode}><FileText className="mr-1.5 h-4 w-4" />Ver como texto</Button>}
          <Button variant="ghost" size="sm" onClick={toggleFull} aria-label={full ? 'Salir de pantalla completa' : 'Pantalla completa'}>
            {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </section>
  );
}
