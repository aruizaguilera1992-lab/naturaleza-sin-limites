import { ShieldCheck, ListOrdered } from 'lucide-react';
import { ActivitySection } from '@/components/shared/ActivitySection';
import { instructionLines } from '@/lib/outingInstructions';
import { cn } from '@/lib/utils';

const HEADING = 'flex items-center gap-2 font-heading font-bold text-foreground';

/**
 * Normas de participación. `className` permite colocarla como tarjeta dentro
 * de la rejilla de la ficha; sin ella conserva el formato de bloque simple.
 * `heading={false}` se usa dentro de un desplegable que ya lleva el título,
 * para que no se repita.
 */
export function OutingRules({ rules, className, heading = true }: { rules?: string | null; className?: string; heading?: boolean }) {
  const norms = instructionLines(rules);
  if (!norms.length) return null;
  return (
    <section className={className ?? 'min-w-0'}>
      {heading && <h2 className={HEADING}><ShieldCheck className="h-4 w-4 text-primary" />Normas</h2>}
      <ul className={cn('list-disc space-y-2 pl-5 text-sm text-muted-foreground', heading && 'mt-3')}>{norms.map((text, i) => <li key={i} className="break-words">{text}</li>)}</ul>
    </section>
  );
}

/**
 * Pasos a seguir, en el orden indicado. `className` permite darle el ancho
 * completo de la ficha. `heading={false}` evita repetir el título del
 * desplegable que la contiene.
 */
export function OutingSteps({ steps, className, heading = true }: { steps?: string | null; className?: string; heading?: boolean }) {
  const sequence = instructionLines(steps);
  if (!sequence.length) return null;
  return (
    <section className={className ?? 'min-w-0'}>
      {heading && <h2 className={HEADING}><ListOrdered className="h-4 w-4 text-primary" />Pasos a seguir</h2>}
      <ol className={cn('list-decimal space-y-2 pl-5 text-sm text-muted-foreground', heading && 'mt-3')}>{sequence.map((text, i) => <li key={i} className="break-words">{text}</li>)}</ol>
    </section>
  );
}

/** Normas y pasos juntos, en dos columnas: se usa en fichas públicas y selectores. */
export function OutingInstructions({ rules, steps }: { rules?: string | null; steps?: string | null }) {
  const norms = instructionLines(rules);
  const sequence = instructionLines(steps);
  if (!norms.length && !sequence.length) return null;
  return (
    <div className="border-t border-border pt-5 text-sm">
      <OutingInstructionSections rules={rules} steps={steps} />
    </div>
  );
}

/**
 * Normas y pasos como apartados plegables, con el mismo formato de las fichas
 * de salida. No pinta nada si la salida no tiene ninguno de los dos.
 */
export function OutingInstructionSections({ rules, steps }: { rules?: string | null; steps?: string | null }) {
  const hasRules = instructionLines(rules).length > 0;
  const hasSteps = instructionLines(steps).length > 0;
  if (!hasRules && !hasSteps) return null;
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-border">
      {hasRules && (
        <ActivitySection title="Normas de participación" icon={ShieldCheck}>
          <OutingRules rules={rules} heading={false} />
        </ActivitySection>
      )}
      {hasSteps && (
        <ActivitySection title="Pasos a seguir" icon={ListOrdered}>
          <OutingSteps steps={steps} heading={false} />
        </ActivitySection>
      )}
    </div>
  );
}
