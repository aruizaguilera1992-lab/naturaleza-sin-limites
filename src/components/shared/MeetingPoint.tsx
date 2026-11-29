import { MapPin } from 'lucide-react';
import { appleMapsUrl, canOpenInAppleMaps, googleMapsUrl, meetingPointEmbedUrl, textWithoutUrl, type MapsTarget } from '@/lib/meetingPoint';
import { useMeetingPointTarget } from '@/hooks/useMeetingPointTarget';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Un único acceso al navegador de mapas y una vista compacta del lugar. */
export function MeetingPointActions({ text, target, className = 'mt-3 flex flex-wrap gap-2' }: { text: string; target?: MapsTarget | null; className?: string }) {
  const isAppleDevice = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent));
  const href = isAppleDevice && canOpenInAppleMaps(text, target) ? appleMapsUrl(text, target) : googleMapsUrl(text);
  const embedUrl = meetingPointEmbedUrl(text, target);
  return (
    <div className={cn(className, 'flex w-full flex-col items-center gap-2')}>
      {embedUrl ? (
        <iframe
          title="Mapa del punto de encuentro"
          src={embedUrl}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="h-36 w-full rounded-md border border-border bg-muted sm:h-40"
        />
      ) : null}
      <Button asChild size="sm" className="normal-case tracking-normal">
        <a href={href} target="_blank" rel="noopener noreferrer">
          <MapPin aria-hidden="true" />Cómo llegar
        </a>
      </Button>
    </div>
  );
}

/** Texto del punto de quedada sin la URL cruda, con el nombre real del sitio si se conoce. */
export function MeetingPointLabel({ text, target }: { text: string; target?: MapsTarget | null }) {
  const base = textWithoutUrl(text).replace(/\s*[:;,]\s*$/, '') || 'Punto de quedada';
  const name = target?.name && !base.toLowerCase().includes(target.name.toLowerCase()) ? target.name : null;
  return <span>{base}{name ? <span className="text-foreground/80"> — {name}</span> : null}</span>;
}

/** Paso del cronograma que es el punto de quedada: texto limpio + botones de mapas. */
export function MeetingPointStep({ text }: { text: string }) {
  const target = useMeetingPointTarget(text);
  return (
    <>
      <p className="text-foreground"><MeetingPointLabel text={text} target={target} /></p>
      <MeetingPointActions text={text} target={target} className="mt-2 flex flex-wrap gap-2" />
    </>
  );
}

/** Punto de encuentro con enlaces interactivos a Google Maps y Apple Maps. */
export function MeetingPoint({ text }: { text: string }) {
  const target = useMeetingPointTarget(text);
  return (
    <div className="mt-6 rounded-lg border border-border bg-card p-4">
      <p className="flex gap-2">
        <MapPin className="h-5 w-5 shrink-0 text-primary" />
        <span className="font-semibold">Punto de encuentro: </span>
        <span className="min-w-0 break-words"><MeetingPointLabel text={text} target={target} /></span>
      </p>
      <MeetingPointActions text={text} target={target} className="mt-3 flex flex-wrap gap-2 pl-7" />
    </div>
  );
}
