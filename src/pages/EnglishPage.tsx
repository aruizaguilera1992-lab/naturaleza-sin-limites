import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Check, MessageCircle, Mountain, ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { HeroSection } from '@/components/HeroSection';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { ContactFormSection } from '@/components/contacto/ContactFormSection';
import { ContactInfoSection } from '@/components/contacto/ContactInfoSection';
import { englishPages, englishOffersFor, type EnglishPageId } from '@/data/englishPages';

const activityPages = ['canyoning', 'ferratas', 'caving'] as const;
const interest = { canyoning: 'barranquismo', ferratas: 'vias-ferratas', caving: 'espeleologia' };
const whatsapp = (text: string) => `https://wa.me/34685609542?text=${encodeURIComponent(text)}`;

export default function EnglishPage({ page }: { page: EnglishPageId }) {
  const content = englishPages[page];
  const activity = page !== 'home' && page !== 'contact' ? page : null;
  const contactHref = activity ? `/en/contact?interes=${interest[activity]}` : '/en/contact';
  const offers = activity ? englishOffersFor(activity) : [];
  return <>
    <Seo title={content.title} description={content.description} path={content.path} />
    {page === 'home' ? <HeroSection language="en" /> : (
      <section className="relative flex min-h-[70vh] items-center overflow-hidden">
        <img src={content.image} alt={content.alt} loading="eager" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-background/80 via-background/65 to-background" />
        <div className="container relative mx-auto px-4 pt-56 pb-20 md:pt-60">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl">
            <h1 className="mb-6 font-heading text-4xl font-bold leading-tight text-foreground sm:text-5xl lg:text-6xl">{content.heading}</h1>
            <p className="mb-8 text-lg leading-relaxed text-foreground/85">{content.intro}</p>
            <div className="flex flex-wrap gap-3">
              <Button variant="hero" size="lg" asChild>{page === 'contact' ? <a href="#formulario">Send an enquiry</a> : <Link to={contactHref}>Enquire about this activity</Link>}</Button>
              <Button variant="outline" size="lg" asChild><a href={whatsapp(`Hi! I'm interested in ${activity ? englishPages[activity].heading.toLowerCase() : 'your adventure activities'}. Could you help me plan a trip?`)} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" />Ask on WhatsApp</a></Button>
            </div>
          </motion.div>
        </div>
      </section>
    )}

    {page === 'home' && <section className="py-16">
      <div className="container mx-auto px-4">
        <h2 className="mb-4 font-heading text-3xl font-bold text-foreground">{content.heading}</h2>
        <p className="mb-8 max-w-3xl text-lg leading-relaxed text-muted-foreground">{content.intro}</p>
        <div className="mb-10 flex flex-wrap justify-center gap-3 sm:justify-start">
          <Button variant="hero" asChild><Link to="/en/contact">Plan my adventure</Link></Button>
          <Button variant="outline" asChild><a href="#experiences">Explore activities</a></Button>
        </div>
        <div id="experiences" className="grid scroll-mt-48 gap-6 md:grid-cols-3">
          {activityPages.map((id) => <article key={id} className="overflow-hidden rounded-xl border border-border bg-card">
            <Link to={englishPages[id].path} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <img src={englishPages[id].image} alt={englishPages[id].alt} loading="lazy" className="h-56 w-full object-cover" />
              <div className="p-6"><h3 className="mb-3 font-heading text-2xl font-bold text-foreground">{id === 'ferratas' ? 'Via ferrata' : id === 'caving' ? 'Caving' : 'Canyoning'}</h3>
                <p className="mb-5 text-sm leading-relaxed text-muted-foreground">{englishPages[id].intro}</p>
                <span className="inline-flex items-center gap-2 font-semibold text-primary">Explore levels<ArrowRight className="h-4 w-4" /></span>
              </div>
            </Link>
          </article>)}
        </div>
      </div>
    </section>}

    {activity && <section className="py-16">
      <div className="container mx-auto px-4">
        <h2 className="mb-3 font-heading text-3xl font-bold text-foreground">Choose your level</h2>
        <p className="mb-8 max-w-2xl text-muted-foreground">Three experiences to match your skills. The exact itinerary is agreed with you according to your group, the season and conditions.</p>
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {offers.map((offer) => <article key={offer.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:border-primary/50">
            <figure className="relative h-48 bg-muted">
              <img src={offer.image} alt={offer.alt} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-background/90 to-transparent" />
              <span className="absolute left-4 top-4 inline-flex gap-1" aria-label={`Level ${offer.level} of 3`}>{[1, 2, 3].map(n => <Mountain key={n} aria-hidden="true" className={`h-6 w-6 ${n <= offer.level ? 'text-primary' : 'text-foreground/40'}`} />)}</span>
              <span className="absolute bottom-4 left-4 font-heading text-3xl font-bold text-foreground">Level {offer.level}</span>
              {offer.credit && <figcaption className="absolute bottom-1 right-2 rounded bg-background/80 px-1 text-[10px] text-muted-foreground">Illustrative photo: <a href={offer.credit.source} target="_blank" rel="noopener noreferrer" className="underline">{offer.credit.author}</a>, {offer.credit.license}</figcaption>}
            </figure>
            <div className="flex flex-1 flex-col p-6">
              <p className="mb-2 font-semibold text-primary">{offer.grade}</p>
              <h3 className="mb-3 font-heading text-xl font-bold text-foreground">{offer.name}</h3>
              <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{offer.description}</p>
              <ul className="mb-5 space-y-2 text-sm text-muted-foreground">{offer.features.map(feature => <li key={feature} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{feature}</li>)}</ul>
              <dl className="mb-6 space-y-2 border-t border-border pt-4 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Minimum age</dt><dd className="text-foreground">{offer.minAge} years</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Fitness</dt><dd className="text-foreground">{offer.fitness}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Previous experience</dt><dd className="text-foreground">{offer.experience ? 'Required' : 'Not required'}</dd></div>
              </dl>
              <div className="mt-auto">
                <p className="font-semibold text-primary">{offer.price === null ? 'Price on request' : <>From <span className="text-2xl">€{offer.price}</span> / person</>}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="hero" size="sm" asChild><Link to={`${contactHref}&nivel=${offer.id}`}>Enquire about this level</Link></Button>
                  <Button variant="outline" size="sm" asChild><a href={whatsapp(`Hi! I'm interested in ${offer.name.toLowerCase()}. Could you tell me the price and availability?`)} target="_blank" rel="noopener noreferrer">WhatsApp</a></Button>
                </div>
              </div>
            </div>
          </article>)}
        </div>
        <p className="mt-6 text-sm text-muted-foreground">Starting prices are per person and are not a confirmed quote. Availability and the final outing details must be agreed before booking.</p>
      </div>
    </section>}

    {page === 'contact' ? <><ContactInfoSection language="en" /><ContactFormSection key="english-contact" language="en" /></> : <>
      <section className="bg-muted/20 py-16"><div className="container mx-auto grid gap-8 px-4 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-7"><ShieldCheck className="mb-4 h-8 w-8 text-primary" aria-hidden="true" /><h2 className="mb-4 font-heading text-2xl font-bold text-foreground">Guidance, equipment and safety</h2><p className="leading-relaxed text-muted-foreground">Our activity offers include a qualified guide, technical equipment and accident and public liability insurance. Your guide explains the equipment and the techniques before you start. Follow the guide’s instructions and tell us about anything that may affect your participation.</p></div>
        <div className="rounded-xl border border-border bg-card p-7"><Mountain className="mb-4 h-8 w-8 text-primary" aria-hidden="true" /><h2 className="mb-4 font-heading text-2xl font-bold text-foreground">A trip that fits your group</h2><p className="leading-relaxed text-muted-foreground">Tell us your experience, group size and dates. We will discuss the right level and confirm the meeting point, duration, what to bring and price for the chosen outing. Respect the natural environment and leave no litter.</p></div>
      </div></section>
      <section className="py-16"><div className="container mx-auto max-w-3xl px-4"><h2 className="mb-6 font-heading text-3xl font-bold text-foreground">Before you book</h2>
        <Accordion type="single" collapsible>
          <AccordionItem value="experience"><AccordionTrigger>Do I need previous experience?</AccordionTrigger><AccordionContent>Beginner experiences are designed as a first introduction. Intermediate and advanced levels have their own fitness and experience requirements. Tell us what you have done before so we can help you choose.</AccordionContent></AccordionItem>
          <AccordionItem value="children"><AccordionTrigger>Can children take part?</AccordionTrigger><AccordionContent>Minimum ages vary by activity and level and are shown on each offer. Let us know the children’s ages before arranging your trip so we can confirm a suitable outing.</AccordionContent></AccordionItem>
          <AccordionItem value="booking"><AccordionTrigger>How do I arrange an outing?</AccordionTrigger><AccordionContent>Send an enquiry with your preferred dates, activity and group size, or contact us on WhatsApp. We confirm availability and the outing details before you make a booking. An enquiry is not a confirmed reservation.</AccordionContent></AccordionItem>
        </Accordion>
      </div></section>
      <section className="pb-16"><div className="container mx-auto px-4"><div className="rounded-2xl border border-border bg-card p-8 text-center md:p-12"><h2 className="mb-4 font-heading text-3xl font-bold text-foreground">Ready for your next adventure?</h2><p className="mb-6 text-muted-foreground">Tell us your dates and experience. Let’s find the right outing for you.</p><Button variant="hero" size="lg" asChild><Link to={contactHref}>Get in touch</Link></Button></div></div></section>
    </>}
  </>;
}