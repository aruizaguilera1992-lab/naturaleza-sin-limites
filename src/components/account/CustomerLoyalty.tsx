import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Award, CalendarDays, History, Loader2, MessageCircle, Mountain, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { PaymentEnvironment } from "@/lib/bookingPayments";
import { loyaltyEntryLabel, type CustomerLoyaltyData } from "@/lib/loyalty";

export function CustomerLoyalty({ environment }: { environment: PaymentEnvironment | null }) {
  const [data, setData] = useState<CustomerLoyaltyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!environment) { setData(null); setLoading(false); return; }
    setLoading(true); setError(false);
    const { data: result, error: requestError } = await supabase.rpc("get_my_loyalty", { _environment: environment });
    if (requestError || !result || typeof result !== "object" || !("ok" in result) || result.ok !== true) {
      setData(null); setError(true);
    } else setData(result as unknown as CustomerLoyaltyData);
    setLoading(false);
  }, [environment]);
  useEffect(() => { void load(); }, [load]);

  const whatsapp = `https://wa.me/34685609542?text=${encodeURIComponent("Hola Antonio, quiero consultar el canje de mis puntos para una próxima reserva.")}`;
  return (
    <section aria-labelledby="my-loyalty-title" className="overflow-hidden rounded-xl border border-primary/30 bg-card">
      <div className="border-b border-border bg-primary/5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><Award className="h-6 w-6 text-primary" /><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Tu fidelización</p><h2 id="my-loyalty-title" className="mt-1 font-heading text-2xl text-foreground">Puntos para tu próxima aventura</h2></div></div><Button variant="ghost" size="sm" aria-label="Actualizar puntos" disabled={loading || !environment} onClick={() => void load()}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></Button></div>
        {loading ? <p role="status" className="mt-5 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Consultando tus puntos…</p> : error ? <p role="alert" className="mt-5 text-sm text-foreground">No se pudieron cargar tus puntos. Inténtalo de nuevo; no se ha realizado ningún canje.</p> : data?.linked ? <>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-3"><div><strong className="font-heading text-5xl text-foreground">{data.balance}</strong><span className="ml-2 text-sm text-muted-foreground">puntos disponibles</span></div><Badge variant="outline">30 puntos = 5 €</Badge></div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Progreso hacia un beneficio de 5 euros" aria-valuemin={0} aria-valuemax={30} aria-valuenow={data.progress}><div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${(data.progress / 30) * 100}%` }} /></div>
          <p className="mt-2 text-sm text-muted-foreground">{data.remaining > 0 ? `Te faltan ${data.remaining} puntos para el siguiente beneficio.` : "Ya tienes puntos suficientes para solicitar un beneficio al guía."}</p>
          {environment === "sandbox" && <p className="mt-2 text-xs text-muted-foreground">Consulta del entorno de pruebas; sus movimientos no se mezclan con el entorno real.</p>}
        </> : <p className="mt-5 text-sm text-muted-foreground">Tu saldo aparecerá cuando administración haya verificado y vinculado tu cuenta.</p>}
      </div>
      {data?.linked && <div className="p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-background/50 p-4"><MessageCircle className="h-5 w-5 text-primary" /><h3 className="mt-2 font-heading text-base text-foreground">Cómo solicitar un canje</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Habla con el guía antes de tu próxima reserva. Con 30 puntos, administración puede conceder manualmente 5 € de beneficio en otra reserva tuya, tras revisar margen y no acumulación. No es un cupón automático.</p><Button asChild variant="outline" className="mt-3 w-full gap-2"><a href={whatsapp} target="_blank" rel="noopener noreferrer">Consultar al guía</a></Button></div>
          <div className="rounded-lg border border-border bg-background/50 p-4"><Mountain className="h-5 w-5 text-primary" /><h3 className="mt-2 font-heading text-base text-foreground">Repetir actividad</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{data.repeatActivity ? `Vuelve a consultar ${data.repeatActivity} o elige otra experiencia del catálogo.` : "Consulta el catálogo y el calendario para elegir tu próxima experiencia."}</p><Button asChild variant="outline" className="mt-3 w-full gap-2"><Link to="/actividades"><CalendarDays className="h-4 w-4" />Repetir una actividad</Link></Button></div>
        </div>
        <div className="mt-6"><h3 className="flex items-center gap-2 font-heading text-lg text-foreground"><History className="h-5 w-5 text-primary" />Tu historial</h3>
          {data.entries.length === 0 ? <p className="mt-3 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Aún no tienes movimientos. Los puntos se abonan cuando el guía confirma la asistencia y la reserva está totalmente liquidada.</p> : <ol className="mt-3 space-y-2">{data.entries.map((entry) => <li key={entry.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"><div><p className="text-sm font-medium text-foreground">{loyaltyEntryLabel(entry)}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(entry.occurredAt).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}{entry.activity ? ` · ${entry.activity}` : ""}</p></div><span className={`shrink-0 font-heading text-lg ${entry.points > 0 ? "text-primary" : "text-foreground"}`}>{entry.points > 0 ? "+" : ""}{entry.points}</span></li>)}</ol>}
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Cada reserva realizada y liquidada suma 10 puntos en total, también las familiares. El guía confirma la asistencia; los pagos por sí solos no la acreditan.</p>
        </div>
      </div>}
    </section>
  );
}
