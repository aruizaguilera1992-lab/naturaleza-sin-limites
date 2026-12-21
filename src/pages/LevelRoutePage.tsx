import { useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Clock, MapPin, MessageCircle, Mountain, User } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { levelOffers } from '@/data/levelOffers';
import { findLevelRoute, levelRouteHref } from '@/data/levelRoutes';

/** Detalle público compacto de un recorrido sin ficha pública coincidente. Solo campos no privados, sin precio. */
export default function LevelRoutePage() {
  const { id, routeId } = useParams();
  const offer = levelOffers.find((o) => o.id === id);
  const r = findLevelRoute(id, routeId);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [id, routeId]);
  if (!offer) return <Navigate to="/actividades" replace />;
  if (!r) return <Navigate to={`/niveles/${offer.id}`} replace />;
  const href = levelRouteHref(r);
  if (href.startsWith('/actividades/')) return <Navigate to={href} replace />;
  const interes = offer.discipline === 'ferratas' ? 'vias-ferratas' : 'barranquismo';
  const wa = `https://wa.me/34685609542?text=${encodeURIComponent(`Hola, me interesa «${r.name}» (${offer.nivel}). ¿Me podéis dar precio y disponibilidad?`)}`;
  const rows: [typeof Mountain, string, string][] = [
    [MapPin, 'Zona', `${r.zone}, ${r.province}`],
    [Mountain, 'Grado técnico', r.grade],
    [Clock, 'Duración total', r.duration],
    [User, 'Edad mínima', `${r.minAge} años`],
  ];
  return (
    <div className="min-h-screen bg-background">
      <Seo title={`${r.name} | ${offer.nombre} | Naturaleza Sin Límites`} description={`${r.name} en ${r.zone}, ${r.province}. ${offer.nombre}: grado técnico, duración y edad mínima.`} path={`/niveles/${offer.id}/recorridos/${r.id}`} />
      <Navbar />
      <main className="container mx-auto max-w-3xl px-4 pt-44 sm:pt-48 md:pt-32 lg:pt-40 pb-16">
        <Link to={`/niveles/${offer.id}#recorridos`} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />{offer.nombre}</Link>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge className="border-primary/40 bg-primary/15 text-primary">Nivel {offer.orden} · {offer.nivel}</Badge>
          {r.orientative && <Badge variant="outline">Nivel orientativo</Badge>}
        </div>
        <h1 className="mt-3 text-3xl sm:text-4xl font-heading font-bold text-foreground [overflow-wrap:anywhere]">{r.name}</h1>
        <dl className="mt-6 grid gap-3 sm:grid-cols-2">
          {rows.map(([Icon, label, value]) => (
            <div key={label} className="rounded-xl border border-border bg-card p-4">
              <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase text-primary"><Icon className="h-4 w-4" />{label}</dt>
              <dd className="mt-1 text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        {r.note && <p className="mt-4 text-sm text-muted-foreground">{r.note}</p>}
        <p role="note" className="mt-6 flex gap-2 rounded-lg border border-primary/40 bg-primary/10 p-4 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          La salida se confirma según permisos, condiciones de acceso, caudal o estado de la vía y meteorología, y según el nivel del grupo.
        </p>
        <div className="mt-8 rounded-xl border border-border bg-card p-5">
          <p className="text-lg font-bold text-primary">Precio a consultar</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="hero" className="min-h-11" asChild><Link to={`/contacto?interes=${interes}`}>Reservar o consultar</Link></Button>
            <Button variant="outline" className="min-h-11" asChild><a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-1 h-4 w-4" />WhatsApp</a></Button>
          </div>
        </div>
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
