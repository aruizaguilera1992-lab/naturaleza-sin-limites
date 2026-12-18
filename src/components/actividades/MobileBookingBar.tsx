import { Link } from 'react-router-dom';
import { MessageCircle, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BookingCta } from '@/lib/bookingCta';

interface MobileBookingBarProps {
  /** Texto del importe ya resuelto por la ficha («55 €», «Precio a consultar»). */
  priceLabel: string;
  /** true cuando el importe es la tarifa orientativa del catálogo (sin salida reservable). */
  orientative?: boolean;
  /** true mientras se comprueba la tarifa: no se enseña ninguna cifra. */
  pricePending: boolean;
  category: string;
  slug: string;
  /** Mismo botón que el panel de escritorio. */
  cta: BookingCta;
  whatsappUrl: string;
}

/** Barra fija inferior en móvil: importe vigente, grupo máximo y CTA táctil >=44px. */
export function MobileBookingBar({ priceLabel, orientative, pricePending, category, slug, cta, whatsappUrl }: MobileBookingBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-card backdrop-blur-md lg:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-4">
        <div className="min-w-0 shrink-0">
          {pricePending
            ? <div aria-label="Comprobando tarifa" className="h-5 w-20 animate-pulse rounded bg-muted" />
            : <p data-testid="mobile-price" className="text-xl font-extrabold leading-none text-primary">{priceLabel}</p>}
          <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground"><Users className="h-3 w-3" /> {orientative ? 'Tarifa orientativa' : 'Máx. 6 por grupo'}</p>
        </div>
        <Button variant="hero" size="default" className="min-h-12 flex-1 text-base" asChild>
          {cta.kind === 'consult' ? (
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-5 w-5" />{cta.label}</a>
          ) : (
            <Link to={`/reservar/${category}/${slug}`}>{cta.label}</Link>
          )}
        </Button>
      </div>
    </div>
  );
}
