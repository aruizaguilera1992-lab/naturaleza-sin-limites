import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Loader2 } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Seo } from "@/components/Seo";
import { Button } from "@/components/ui/button";
import { getPublicActivityEventById } from "@/hooks/useActivityEvents";

const FULL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PublicBookingRedirect() {
  const { id = "" } = useParams<{ id: string }>();
  const validId = FULL_UUID.test(id);
  const { data: event, isPending, isError } = useQuery({
    queryKey: ["public-booking-event", id],
    queryFn: () => getPublicActivityEventById(id),
    enabled: validId,
    retry: false,
  });

  if (event && !event.isFull) {
    const bookingUrl = `/reservar/${event.category}/${event.slug}?evento=${event.id}`;
    return <Navigate to={bookingUrl} replace />;
  }

  if (!validId || isError || (!isPending && !event) || event?.isFull) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <Seo
          title="Salida no disponible | Naturaleza Sin Límites"
          description="La salida solicitada no está disponible. Consulta las próximas fechas en el calendario."
          path="/r"
          noindex
        />
        <div className="max-w-lg text-center">
          <CalendarDays className="mx-auto mb-5 h-10 w-10 text-primary" aria-hidden="true" />
          <h1 className="mb-3 font-heading text-3xl font-bold text-foreground">Esta salida no está disponible</h1>
          <p className="mb-7 text-muted-foreground">
            Puede que esté completa, que la fecha haya pasado o que ya no esté publicada. Consulta otras fechas en el calendario.
          </p>
          <Button asChild size="lg" className="transition-all duration-300 active:scale-95">
            <Link to="/calendario">Ver calendario</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4" role="status">
      <div className="flex items-center gap-3 text-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
        <span>Comprobando la salida…</span>
      </div>
    </main>
  );
}
