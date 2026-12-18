import { useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { AlertTriangle, ArrowLeft, Baby, Camera, Check, Clock, ExternalLink, MapPin, Mountain, ShieldCheck, Sparkles, Sun, Users } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { ScrollToTop } from '@/components/ScrollToTop';
import { Badge } from '@/components/ui/badge';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { getActivityCatalogImage, getActivityProfile, getRelatedProfiles, isSellable } from '@/data/activityProfiles';
import { useCatalogForOuting } from '@/hooks/useCatalogForOuting';
import { useActivityEvents } from '@/hooks/useActivityEvents';
import { useOutingPhotoState } from '@/hooks/useOutingPhoto';
import { buildOutingFaqs, formatEuros, mergeActivitySheet, priceText } from '@/lib/catalogSync';
import { bookingCta } from '@/lib/bookingCta';
import { safeVideoEmbed } from '@/lib/safeVideo';
import { getActivityMedia, getActivityMediaCollection } from '@/data/activityMedia';
import { SITE_URL } from '@/lib/site';
import { MobileBookingBar } from '@/components/actividades/MobileBookingBar';
import { ActivityHeroCarousel } from '@/components/actividades/ActivityHeroCarousel';
import { ActivityBookingPanel } from '@/components/actividades/ActivityBookingPanel';
import { TechnicalSheet } from '@/components/actividades/TechnicalSheet';

/** Primeras frases completas de un texto: nunca corta a mitad de frase ni añade puntos suspensivos. */
function firstSentences(value: string, sentences = 2) {
  const parts = value.match(/[^.!?]+[.!?]+/g) ?? [value];
  return parts.slice(0, sentences).join(' ').trim() || value.trim();
}

/** Une los fragmentos que caben en el límite; nunca corta uno a medias. */
function fit(parts: string[], max: number, joiner = ' ') {
  let out = '';
  for (const part of parts.filter(Boolean)) {
    const next = out ? `${out}${joiner}${part}` : part;
    if (next.length > max) break;
    out = next;
  }
  return out;
}

/** Texto en párrafos tal como lo escribió el admin (línea en blanco o salto de línea). */
function paragraphs(value: string) {
  return value.split(/\n+/).map((p) => p.trim()).filter(Boolean);
}

export default function ActivityProfilePage() {
  const { category, slug } = useParams<{ category: string; slug: string }>();
  const activity = getActivityProfile(category, slug);
  // Ficha del catálogo del panel: un solo modelo público con la salida y la solicitud de fecha.
  const { override, state } = useCatalogForOuting(activity?.category, activity?.slug);
  const { events, loading: eventsLoading } = useActivityEvents({ category: category ?? '', slug: slug ?? '' });
  const photo = useOutingPhotoState(category ?? '', slug ?? '', override?.imagePath);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [category, slug]);
  if (!activity) return <Navigate to={category === 'escalada' ? '/escalada' : '/actividades'} replace />;

  const sheet = mergeActivitySheet(activity, override, state);
  const loading = state === 'loading';
  const openEvents = eventsLoading ? [] : events.filter((e) => !e.isFull);
  // Solo un producto activo (con tarifa propia) admite solicitud de fecha; el resto, consulta.
  const cta = bookingCta({ bookable: isSellable(activity), openDates: openEvents.length, loading: eventsLoading });

  // Con plazas reservables manda el precio real de esas salidas (el que se cobra);
  // sin ellas, la tarifa del catálogo se enseña como orientativa.
  const outingPrices = openEvents.map((e) => e.pricePerPerson).filter((v): v is number => typeof v === 'number' && v > 0);
  const fromOutings = cta.kind === 'book' && outingPrices.length > 0;
  const outingPrice = fromOutings ? Math.min(...outingPrices) : null;
  const shownPrice = fromOutings ? outingPrice : sheet.price;
  const pricePending = !fromOutings && sheet.priceSource === 'pending';
  const priceLabel = fromOutings
    ? `${outingPrices.some((v) => v !== outingPrice) ? 'Desde ' : ''}${formatEuros(outingPrice!)}`
    : priceText(sheet);
  const priceCaption = !fromOutings && sheet.price ? 'Tarifa orientativa por persona' : 'Precio por persona';

  const related = getRelatedProfiles(activity);
  const canonical = `${SITE_URL}/actividades/${activity.category}/${activity.slug}`;
  const place = [sheet.zone, sheet.province].filter(Boolean).join(', ');
  const brand = 'Naturaleza Sin Límites';
  const metaTitle =
    [`${sheet.title} en ${sheet.zone} | ${brand}`, `${sheet.title} | ${brand}`].find((t) => t.length <= 60) ?? sheet.title;
  const ageText = sheet.minAgeYears ? `Desde ${sheet.minAgeYears} años` : '';
  const metaDescription = fit([
    `${activity.categoryLabel} en ${place}.`,
    sheet.duration && `Duración: ${sheet.duration}.`,
    sheet.grade && `Grado ${sheet.grade}.`,
    ageText && `${ageText}.`,
    shownPrice ? `${priceLabel} por persona.` : '',
    'Consulta requisitos y fechas.',
  ].filter(Boolean) as string[], 155) || `${sheet.title}.`;
  const numericPrice = shownPrice ?? undefined;
  const whatsappBase = 'https://wa.me/34685609542?text=';
  const consultUrl = `${whatsappBase}${encodeURIComponent(`Hola, quiero consultar disponibilidad de ${sheet.title}, en ${sheet.zone}.`)}`;
  const sourceMedia = getActivityMedia(activity.slug);
  const baseGallery = getActivityMediaCollection(activity.category, activity.slug, sourceMedia ?? {
    src: activity.image,
    alt: activity.imageAlt,
    sourceUrl: activity.sourceUrl ?? canonical,
    sourceTitle: activity.name,
    license: 'Referencia del catálogo',
    status: 'propia-pendiente',
  });
  // Foto propia de la ficha del panel: solo la que entrega el servicio de fotos autorizado.
  const ownPhoto = override?.imagePath ? photo.url : null;
  const waitingPhoto = loading || (Boolean(override?.imagePath) && !photo.settled);
  const gallery = ownPhoto
    ? { ...baseGallery, images: [{ src: ownPhoto, alt: sheet.title, sourceUrl: canonical, sourceTitle: sheet.title, license: 'Fotografía propia de Naturaleza Sin Límites', status: 'propia' as const }] }
    : baseGallery;
  const videoEmbed = safeVideoEmbed(sheet.videoUrl);
  const faqs = fromOutings
    ? buildOutingFaqs({ ...sheet, price: outingPrice, priceSource: 'outing' }, { place: sheet.zone, province: sheet.province })
    : sheet.faqs;

  const structuredData = loading ? [] : [
    { '@context': 'https://schema.org', '@type': 'Product', name: sheet.title, description: metaDescription, category: activity.categoryLabel, image: !ownPhoto && !activity.photoPending && activity.image.startsWith('http') ? activity.image : undefined, url: canonical, brand: { '@type': 'Brand', name: brand }, ...(numericPrice ? { offers: { '@type': 'Offer', priceCurrency: 'EUR', price: numericPrice, availability: 'https://schema.org/LimitedAvailability', url: canonical } } : {}) },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((faq) => ({ '@type': 'Question', name: faq.question, acceptedAnswer: { '@type': 'Answer', text: faq.answer } })) },
    { '@context': 'https://schema.org', '@type': 'LocalBusiness', '@id': `${SITE_URL}/#business`, name: brand, areaServed: `${sheet.province}, Andalucía`, telephone: '+34685609542', email: 'naturaleza.s.limites@gmail.com', url: SITE_URL },
  ];

  const highlightIcons = [Sparkles, Mountain, Users, Sun];
  const technicalRows = ([
    ['Tipo de actividad', activity.type], ['Duración total', sheet.duration], ['Duración efectiva', sheet.effectiveDuration], ['Grado técnico', sheet.grade], ['Nivel de experiencia', sheet.levelLabel === sheet.grade ? '' : sheet.levelLabel], ['Nivel físico', sheet.fitness], ['Temporada', sheet.season], ['Grupo mínimo/máximo', sheet.group], ['Ratio guía-participantes', sheet.guideRatio], ['Aproximación y retorno', sheet.approachReturn], ['Elementos técnicos', sheet.technicalElements.join(', ')], ['Zona de encuentro', sheet.meetingPoint],
  ] as [string, string][]).filter(([, value]) => Boolean(value?.trim()));
  const list = (items: string[], Icon = Check) => <ul className="grid gap-2.5 text-sm text-muted-foreground">{items.map((item) => <li key={item} className="flex gap-2"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{item}</li>)}</ul>;
  const extraSafety = sheet.requirements.filter((item) =>
    !['Edad mínima', 'Nivel físico', 'Experiencia previa'].some((l) => item.startsWith(`${l}:`)) &&
    !/^(Seguro y acreditación profesional|Permisos y regulación):/i.test(item) &&
    !/^La salida queda condicionada a la meteorología/i.test(item),
  );
  const trigger = 'min-h-14 font-heading text-lg text-left';
  const itinerary = sheet.itinerary.slice(0, 5);
  // Cabecera: el resumen de la ficha completo; sin resumen, las primeras frases enteras.
  const headerDescription = sheet.summary || firstSentences(sheet.description, 2);
  const showLevel = Boolean(sheet.levelLabel) && sheet.levelLabel !== sheet.grade;
  const skeleton = (className: string) => <div aria-hidden="true" className={`animate-pulse rounded-md bg-muted ${className}`} />;

  return (
    <div className="min-h-screen bg-background pb-24 text-foreground lg:pb-0">
      <Helmet>
        <title>{metaTitle}</title><meta name="description" content={metaDescription} /><link rel="canonical" href={canonical} />
        <meta property="og:title" content={metaTitle} /><meta property="og:description" content={metaDescription} /><meta property="og:type" content="website" /><meta property="og:url" content={canonical} /><meta name="twitter:card" content="summary_large_image" />
        {structuredData.map((data, index) => <script key={index} type="application/ld+json">{JSON.stringify(data)}</script>)}
      </Helmet>
      <Navbar />
      <main className="pt-20 sm:pt-24 lg:pt-28">
        {waitingPhoto ? (
          <div className="container mx-auto px-4 pt-24 sm:pt-16 lg:pt-10">{skeleton('h-48 w-full sm:h-64 lg:h-80')}</div>
        ) : activity.photoPending && !ownPhoto ? (
          <div role="img" aria-label={`Fotografía de ${sheet.title} pendiente`} className="container mx-auto px-4 pt-24 sm:pt-16 lg:pt-10">
            <div className="flex h-48 w-full sm:h-64 lg:h-80 flex-col items-center justify-center gap-2 rounded-lg border border-border bg-muted/40 text-muted-foreground">
              <Camera className="h-8 w-8" aria-hidden="true" />
              <span className="text-sm font-medium">Fotografía del recorrido pendiente</span>
            </div>
          </div>
        ) : (
          <ActivityHeroCarousel key={`${activity.category}/${activity.slug}/${ownPhoto ? 'propia' : 'base'}`} title={sheet.title} media={gallery} fallbackSrc={ownPhoto ? undefined : getActivityCatalogImage(activity.category, activity.slug) ?? undefined} />
        )}

        {/* CABECERA: título, descripción comercial breve y datos clave justo tras la galería */}
        <div className="container mx-auto px-4">
          <header className="border-b border-border py-8 lg:py-10">
            <Link to="/actividades" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Volver al catálogo</Link>
            <Badge className="mb-3 border-primary/40 bg-primary/15 text-primary">{activity.categoryLabel}</Badge>
            {loading ? (
              <div role="status" aria-label="Cargando la ficha de la actividad" className="space-y-4">
                {skeleton('h-10 w-3/4')}{skeleton('h-5 w-full max-w-2xl')}{skeleton('h-11 w-full max-w-xl')}
              </div>
            ) : (<>
            <h1 className="font-heading text-3xl font-extrabold leading-tight sm:text-5xl [overflow-wrap:anywhere]">{sheet.title}</h1>
            {headerDescription && <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">{headerDescription}</p>}
            <ul className="mt-6 flex flex-wrap gap-3 text-sm" data-testid="activity-facts">
              <li className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4"><MapPin className="h-4 w-4 text-primary" />{place}</li>
              {sheet.grade && <li className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4"><Mountain className="h-4 w-4 text-primary" />{showLevel ? `Grado técnico ${sheet.grade}` : sheet.grade}</li>}
              {showLevel && <li className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4"><Sparkles className="h-4 w-4 text-primary" />Nivel: {sheet.levelLabel}</li>}
              {sheet.duration && <li className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4"><Clock className="h-4 w-4 text-primary" />{sheet.duration}</li>}
              {ageText && <li className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4"><Baby className="h-4 w-4 text-primary" />{ageText}</li>}
              <li className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 font-semibold text-primary"><Users className="h-4 w-4" />Máximo 6 participantes</li>
            </ul>
            </>)}
            {activity.category === 'vias-ferratas' && activity.slug === 'ferrata-el-chorro' && (
              <p role="note" data-testid="caminito-note" className="mt-5 rounded-md border border-primary/40 bg-primary/10 p-4 text-sm font-semibold leading-6 text-foreground">
                Actividad distinta del Caminito del Rey. No incluye su entrada; el Caminito es un sendero de pasarelas, no una vía ferrata.
              </p>
            )}
          </header>
        </div>

        <div className="container mx-auto grid min-w-0 gap-10 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:py-12">
          {loading ? (
            <div className="min-w-0 space-y-6" aria-hidden="true">{skeleton('h-40 w-full')}{skeleton('h-56 w-full')}{skeleton('h-40 w-full')}</div>
          ) : (
          <article className="min-w-0 space-y-12">
            {sheet.descriptionFromCatalog && (
              <section aria-labelledby="descripcion">
                <h2 id="descripcion" className="mb-4 font-heading text-2xl font-bold">La actividad</h2>
                <div className="space-y-4 text-base leading-7 text-muted-foreground">{paragraphs(sheet.description).map((text, i) => <p key={i}>{text}</p>)}</div>
              </section>
            )}
            {videoEmbed && (
              <section aria-labelledby="video">
                <h2 id="video" className="mb-4 font-heading text-2xl font-bold">La actividad en vídeo</h2>
                <div className="overflow-hidden rounded-lg border border-border bg-black/40">
                  <iframe src={videoEmbed} title={`Vídeo de ${sheet.title}`} className="aspect-video w-full" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
                </div>
              </section>
            )}
            {/* BENEFICIOS: cuatro tarjetas compactas específicas de la actividad */}
            {sheet.highlights.length > 0 && <section aria-labelledby="destacados">
              <h2 id="destacados" className="mb-4 font-heading text-2xl font-bold">Lo más destacado</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {sheet.highlights.slice(0, 4).map((item, i) => { const Icon = highlightIcons[i % 4]; return (
                  <li key={item} className="flex items-center gap-3 rounded-lg border border-border bg-card p-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
                    <span className="text-sm font-semibold leading-snug">{item}</span>
                  </li>); })}
              </ul>
            </section>}

            {/* ITINERARIO visual de 3-5 pasos */}
            <section aria-labelledby="itinerario">
              <h2 id="itinerario" className="mb-5 font-heading text-2xl font-bold">Cómo será la actividad</h2>
              <ol className="relative space-y-5 border-l-2 border-primary/30 pl-6">
                {itinerary.map((step, i) => (
                  <li key={step} className="relative">
                    <span className="absolute -left-[35px] flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                    <p className="text-sm leading-6 text-muted-foreground">{step}</p>
                  </li>
                ))}
              </ol>
            </section>

            {/* QUÉ INCLUYE / QUÉ LLEVAR en dos columnas */}
            <section aria-labelledby="incluye-llevar" className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-card p-5">
                <h2 id="incluye-llevar" className="mb-4 font-heading text-xl font-bold">Qué incluye</h2>
                {list(sheet.includes)}
              </div>
              <div className="rounded-lg border border-border bg-card p-5">
                <h2 className="mb-4 font-heading text-xl font-bold">Qué llevar</h2>
                {list(sheet.bring)}
              </div>
            </section>

            {/* FICHA TÉCNICA interactiva: pestañas por bloque y celdas desplegables */}
            <TechnicalSheet rows={technicalRows} sourceUrl={activity.sourceUrl} />

            {/* TU GUÍA Y SEGURIDAD: solo credenciales y requisitos presentes en los datos */}
            <section aria-labelledby="guia-seguridad" className="rounded-lg border border-primary/30 bg-primary/5 p-5 sm:p-6">
              <h2 id="guia-seguridad" className="mb-4 flex items-center gap-2 font-heading text-2xl font-bold"><ShieldCheck className="h-6 w-6 text-primary" /> Tu guía y la seguridad</h2>
              <dl className="grid gap-4 text-sm sm:grid-cols-3">
                {([['Edad mínima', sheet.minAgeYears ? `${sheet.minAgeYears} años` : sheet.minAge], ['Nivel físico', sheet.fitness], ['Experiencia previa', typeof override?.experience === 'boolean' ? sheet.experience : activity.previousExperience]] as [string, string][]).filter(([, v]) => v?.trim()).map(([l, v]) => (
                  <div key={l}><dt className="text-xs text-muted-foreground">{l}</dt><dd className="mt-1 font-semibold">{v}</dd></div>
                ))}
              </dl>
              {sheet.guideRatio && <p className="mt-4 text-sm text-muted-foreground"><span className="font-semibold text-foreground">Ratio guía-participantes: </span>{sheet.guideRatio}</p>}
              {sheet.insurancePermits.length > 0 && <p className="mt-2 text-sm text-muted-foreground"><span className="font-semibold text-foreground">Seguros y permisos: </span>{sheet.insurancePermits.join(' · ')}</p>}
              {extraSafety.length > 0 && <div className="mt-4">{list(extraSafety, AlertTriangle)}</div>}
            </section>

            {/* FAQs y condiciones en acordeones */}
            <section aria-label="Preguntas frecuentes y condiciones">
              <Accordion type="multiple" className="border-t border-border">
                <AccordionItem value="condiciones">
                  <AccordionTrigger className={trigger}>Condiciones</AccordionTrigger>
                  <AccordionContent className="space-y-3 text-sm leading-7 text-muted-foreground">
                    {sheet.weatherPolicy && <p><span className="font-semibold text-foreground">Meteorología: </span>{firstSentences(sheet.weatherPolicy, 1)}</p>}
                    {sheet.cancellationPolicy && <p><span className="font-semibold text-foreground">Cancelación: </span>{firstSentences(sheet.cancellationPolicy, 1)}</p>}
                    <p><span className="font-semibold text-foreground">Reserva: </span>en una salida programada, señal del 30 % para confirmar la plaza; una fecha a petición se solicita sin ningún cobro.</p>
                  </AccordionContent>
                </AccordionItem>
                {sheet.localSections.length > 0 && (
                  <AccordionItem value="zona">
                    <AccordionTrigger className={trigger}>Sobre la zona y la actividad</AccordionTrigger>
                    <AccordionContent className="space-y-5 text-sm leading-7 text-muted-foreground">
                      {sheet.localSections.map((section) => <div key={section.heading}><h3 className="mb-2 font-semibold text-foreground">{section.heading}</h3>{section.paragraphs[0] && <p>{firstSentences(section.paragraphs[0], 2)}</p>}</div>)}
                    </AccordionContent>
                  </AccordionItem>
                )}
                <AccordionItem value="faq">
                  <AccordionTrigger className={trigger}>Preguntas frecuentes</AccordionTrigger>
                  <AccordionContent className="space-y-4">{faqs.map((faq) => <div key={faq.question}><h3 className="font-semibold">{faq.question}</h3><p className="mt-1 text-sm leading-7 text-muted-foreground">{faq.answer}</p></div>)}</AccordionContent>
                </AccordionItem>
              </Accordion>
            </section>

            <section><h2 className="mb-5 font-heading text-2xl font-bold">Actividades relacionadas</h2><div className="grid gap-4 sm:grid-cols-3">{related.map((item) => <Link key={item.id} to={`/actividades/${item.category}/${item.slug}`} className="group overflow-hidden rounded-lg border border-border bg-card">{item.category === 'barranquismo' ? <div className="flex aspect-video w-full items-center justify-center gap-2 bg-muted/40 text-xs text-muted-foreground"><Camera className="h-4 w-4" aria-hidden="true" />Fotografía pendiente</div> : <img src={item.image} alt={item.imageAlt} loading="lazy" decoding="async" className="aspect-video w-full object-cover" />}<div className="p-4"><p className="text-xs text-primary">{item.categoryLabel} · {item.zone}</p><h3 className="mt-1 text-base group-hover:text-primary [overflow-wrap:anywhere]">{item.name}</h3></div></Link>)}</div></section>
          </article>
          )}

          {/* RESERVA: panel lateral sticky con precio, fechas y plazas reales */}
          <aside className="hidden min-w-0 lg:sticky lg:top-32 lg:block lg:self-start">
            <ActivityBookingPanel category={activity.category} slug={activity.slug} priceLabel={priceLabel} priceCaption={priceCaption} pricePending={pricePending} openEvents={openEvents} eventsLoading={eventsLoading} cta={cta} whatsappUrl={consultUrl} />
          </aside>
        </div>
      </main>
      <Footer />
      <MobileBookingBar priceLabel={priceLabel} orientative={priceCaption.startsWith('Tarifa')} pricePending={pricePending} category={activity.category} slug={activity.slug} cta={cta} whatsappUrl={consultUrl} />
      <div className="hidden lg:block"><WhatsAppButton /></div><ScrollToTop />
    </div>
  );
}
