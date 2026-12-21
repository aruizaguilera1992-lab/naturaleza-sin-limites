import { Link } from 'react-router-dom';
import { ArrowRight, Clock, MapPin, Mountain, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { levelRouteHref, routesForLevel, shownAge, shownDuration } from '@/data/levelRoutes';

/** Recorridos del nivel: tarjetas con resumen confirmado y enlace a su ficha pública. */
export function LevelRoutesSection({ levelId }: { levelId: string }) {
  const routes = routesForLevel(levelId);
  if (!routes.length) return null;
  return (
    <section id="recorridos" aria-labelledby="recorridos-title" className="mt-10 scroll-mt-32">
      <h2 id="recorridos-title" className="text-2xl font-heading font-bold text-foreground">Recorridos de este nivel</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {routes.length} recorridos. El grado del nivel es una referencia: cada recorrido muestra su propio grado técnico. Todas las salidas dependen de permisos, condiciones de acceso y meteorología.
      </p>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2">
        {routes.map((r) => {
          const duration = shownDuration(r);
          const age = shownAge(r);
          return (
            <li key={r.id} className="flex flex-col rounded-xl border border-border bg-card p-5 transition-all duration-300 hover:border-primary/50">
              <h3 className="font-heading text-lg font-bold leading-6 text-foreground [overflow-wrap:anywhere]">{r.name}</h3>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0 text-primary" />{r.zone}, {r.province}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant="outline" className="gap-1"><Mountain className="h-3.5 w-3.5 text-primary" />{r.grade}</Badge>
                {r.orientative && <Badge variant="outline" className="text-muted-foreground">Nivel orientativo</Badge>}
              </div>
              {(duration || age) && (
                <ul className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
                  {duration && <li className="flex items-center gap-1.5"><Clock className="h-4 w-4 shrink-0 text-primary" />Duración total: {duration}</li>}
                  {age && <li className="flex items-center gap-1.5"><User className="h-4 w-4 shrink-0 text-primary" />Edad mínima: {age} años</li>}
                </ul>
              )}
              <div className="mt-auto pt-4">
                <Button variant="outline" size="sm" className="min-h-11 w-full gap-1 transition-all duration-300 active:scale-95" asChild>
                  <Link to={levelRouteHref(r)}>Ver ficha del recorrido <ArrowRight className="h-4 w-4" /></Link>
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
