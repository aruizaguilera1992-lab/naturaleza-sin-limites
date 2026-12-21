import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, History, Loader2, RefreshCw, RotateCcw, SlidersHorizontal, TicketCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { formatPaymentAmount, type PaymentEnvironment } from "@/lib/bookingPayments";
import { formatCustomerBookingDate, isUpcomingCustomerBooking } from "@/lib/customerAccount";
import { loyaltyEntryLabel, loyaltyReasonLabel, LOYALTY_REDEMPTION_POINTS, type AdminLoyaltyData, type LoyaltyBooking } from "@/lib/loyalty";

const STATE_LABELS: Record<LoyaltyBooking["state"], string> = {
  elegible: "Lista para cerrar",
  pendiente: "Pendiente",
  acreditada: "10 puntos acreditados",
  anulada: "Abono anulado",
  cancelacion_pendiente: "Cancelada · anulación pendiente",
  no_elegible: "No elegible",
};

type Props = { contactId: string; environment: PaymentEnvironment | null; onChanged?: () => void };
type Result = { ok: boolean; reason?: string; status?: string; reused?: boolean; balance?: number };

export function ContactLoyalty({ contactId, environment, onChanged }: Props) {
  const { toast } = useToast();
  const [data, setData] = useState<AdminLoyaltyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [closing, setClosing] = useState<LoyaltyBooking | null>(null);
  const [attended, setAttended] = useState(false);
  const [incidentsReviewed, setIncidentsReviewed] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustPoints, setAdjustPoints] = useState("10");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustmentKey, setAdjustmentKey] = useState("");
  const [reversing, setReversing] = useState<LoyaltyBooking | null>(null);
  const [reversalCode, setReversalCode] = useState("correccion");
  const [reversalReason, setReversalReason] = useState("");
  const [refundConfirmed, setRefundConfirmed] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [redemptionBooking, setRedemptionBooking] = useState("");
  const [redemptionReason, setRedemptionReason] = useState("");
  const [benefitGranted, setBenefitGranted] = useState(false);
  const [marginConfirmed, setMarginConfirmed] = useState(false);

  const load = useCallback(async () => {
    if (!environment) { setLoading(false); setData(null); return; }
    setLoading(true);
    const { data: result, error } = await supabase.rpc("admin_get_contact_loyalty", { _contact_id: contactId, _environment: environment });
    if (error || !result || typeof result !== "object" || !("ok" in result) || result.ok !== true) {
      setData(null);
      toast({ title: "No se pudo cargar la fidelización", description: "No se ha cambiado ningún punto ni pago.", variant: "destructive" });
    } else setData(result as unknown as AdminLoyaltyData);
    setLoading(false);
  }, [contactId, environment, toast]);

  useEffect(() => { void load(); }, [load]);

  const finish = async (result: Result | null, error: unknown, success: { title: string; description: string }) => {
    const ok = !error && result?.ok === true;
    toast(ok ? success : { title: "Operación no realizada", description: loyaltyReasonLabel(result?.reason) ?? "No se ha cambiado ningún punto ni pago.", variant: "destructive" });
    if (ok) { await load(); onChanged?.(); }
    return ok;
  };

  const reconcile = async (booking: LoyaltyBooking) => {
    if (!environment || busy) return;
    setBusy(`reconcile-${booking.id}`);
    const { data: result, error } = await supabase.rpc("admin_reconcile_loyalty_credit", { _booking_id: booking.id, _environment: environment });
    await finish(result as Result | null, error, { title: "Conciliación completada", description: "Se han acreditado 10 puntos una única vez. No se ha modificado ningún cobro." });
    setBusy(null);
  };

  const confirmAttendance = async () => {
    if (!closing || !environment || busy) return;
    setBusy("attendance");
    const { data: result, error } = await supabase.rpc("admin_confirm_loyalty_attendance", {
      _booking_id: closing.id, _environment: environment, _attended: attended, _incidents_reviewed: incidentsReviewed,
    });
    const typed = result as Result | null;
    const ok = await finish(typed, error, {
      title: typed?.status === "acreditado" ? "Asistencia y 10 puntos confirmados" : "Asistencia confirmada · pendiente de liquidar",
      description: typed?.status === "acreditado" ? "La reserva está liquidada y el abono queda registrado una sola vez." : "No se han abonado puntos todavía. Concilia cuando el saldo esté liquidado.",
    });
    if (ok) setClosing(null);
    setBusy(null);
  };

  const saveAdjustment = async () => {
    if (!environment || busy) return;
    setBusy("adjustment");
    const { data: result, error } = await supabase.rpc("admin_adjust_loyalty", {
      _contact_id: contactId, _points: Number(adjustPoints), _reason: adjustReason.trim(), _environment: environment, _operation_key: adjustmentKey,
    });
    const ok = await finish(result as Result | null, error, { title: "Ajuste registrado", description: "Se ha añadido un movimiento compensatorio; el historial anterior permanece intacto." });
    if (ok) setAdjusting(false);
    setBusy(null);
  };

  const reverseCredit = async () => {
    if (!reversing?.creditEntryId || busy) return;
    setBusy("reversal");
    const { data: result, error } = await supabase.rpc("admin_reverse_loyalty_credit", {
      _credit_entry_id: reversing.creditEntryId, _reason_code: reversalCode, _reason: reversalReason.trim(), _total_refund_confirmed: refundConfirmed,
    });
    const ok = await finish(result as Result | null, error, { title: "Abono anulado", description: "La compensación queda registrada una sola vez. No se ha modificado ningún pago." });
    if (ok) setReversing(null);
    setBusy(null);
  };

  const redeem = async () => {
    if (!environment || busy) return;
    setBusy("redemption");
    const { data: result, error } = await supabase.rpc("admin_redeem_loyalty", {
      _contact_id: contactId, _booking_id: redemptionBooking, _environment: environment, _reason: redemptionReason.trim(),
      _benefit_granted: benefitGranted, _margin_no_stack_confirmed: marginConfirmed,
    });
    const ok = await finish(result as Result | null, error, { title: "Canje supervisado registrado", description: "30 puntos por 5 € de beneficio ya concedido manualmente. No se han alterado importes ni creado cupones." });
    if (ok) setRedeeming(false);
    setBusy(null);
  };

  const redemptionTargets = useMemo(() => data?.bookings.filter((booking) => booking.status === "confirmada" && !booking.creditEntryId && !booking.attendanceConfirmedAt && isUpcomingCustomerBooking(booking)) ?? [], [data]);
  const openAdjustment = () => { setAdjustPoints("10"); setAdjustReason(""); setAdjustmentKey(crypto.randomUUID()); setAdjusting(true); };
  const openRedemption = () => { setRedemptionBooking(redemptionTargets[0]?.id ?? ""); setRedemptionReason(""); setBenefitGranted(false); setMarginConfirmed(false); setRedeeming(true); };

  return (
    <section aria-labelledby="loyalty-title" className="space-y-5">
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3"><Award className="h-6 w-6 text-primary" /><div><h2 id="loyalty-title" className="font-heading text-xl text-foreground">Fidelización</h2><p className="mt-1 text-xs text-muted-foreground">Entorno {environment === "live" ? "real" : "de pruebas"} · movimientos independientes</p></div></div>
          <Button variant="ghost" size="sm" aria-label="Actualizar fidelización" disabled={loading || !environment} onClick={() => void load()}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></Button>
        </div>
        {!environment ? <p role="alert" className="mt-4 text-sm text-foreground">Configura el entorno para consultar el programa. No se ha usado ninguno por defecto.</p> : loading ? <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Consultando movimientos…</p> : data && (
          <>
            <div className="mt-5 flex items-end gap-3"><strong className="font-heading text-5xl text-foreground">{data.balance}</strong><span className="pb-1 text-sm text-muted-foreground">puntos disponibles</span></div>
            <p className="mt-2 text-sm text-muted-foreground">30 puntos = 5 € de beneficio manual en otra reserva del mismo titular.</p>
            {!data.linked && <p role="note" className="mt-4 rounded-lg border border-border bg-card p-3 text-sm text-foreground">Vincula y verifica primero la cuenta del titular desde Ficha. No se asignan puntos por coincidencias de contacto.</p>}
            {data.linked && !data.profileVerified && <p role="alert" className="mt-4 text-sm text-foreground">El perfil o el correo del titular no están verificados.</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" className="gap-2" disabled={!data.linked || !data.profileVerified || busy !== null} onClick={openAdjustment}><SlidersHorizontal className="h-4 w-4" />Ajuste o corrección</Button>
              <Button className="gap-2" disabled={!data.linked || data.balance < LOYALTY_REDEMPTION_POINTS || redemptionTargets.length === 0 || busy !== null} onClick={openRedemption}><TicketCheck className="h-4 w-4" />Registrar canje</Button>
            </div>
            {data.linked && data.balance < LOYALTY_REDEMPTION_POINTS && <p className="mt-2 text-xs text-muted-foreground">Faltan {Math.max(0, LOYALTY_REDEMPTION_POINTS - data.balance)} puntos para poder canjear.</p>}
          </>
        )}
      </div>

      {data?.linked && <>
        <section aria-labelledby="loyalty-bookings-title">
          <h3 id="loyalty-bookings-title" className="font-heading text-lg text-foreground">Cierre de reservas</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">La asistencia siempre se confirma expresamente. Un pago o una fecha pasada no la presuponen.</p>
          {data.bookings.length === 0 ? <p className="mt-3 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No hay reservas firmemente vinculadas a este contacto.</p> : <ul className="mt-3 space-y-3">{data.bookings.map((booking) => (
            <li key={booking.id} className="rounded-xl border border-border bg-background/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-medium text-foreground">{booking.activity}</h4><p className="mt-1 text-sm text-muted-foreground">{formatCustomerBookingDate(booking.date)}</p></div><Badge variant={booking.state === "acreditada" ? "default" : "outline"}>{STATE_LABELS[booking.state]}</Badge></div>
              <p className="mt-3 text-sm text-muted-foreground">Pagado {formatPaymentAmount(booking.summary.paidCents, booking.summary.currency)}{booking.summary.totalCents !== null ? ` de ${formatPaymentAmount(booking.summary.totalCents, booking.summary.currency)}` : " · total a confirmar"}</p>
              {loyaltyReasonLabel(booking.reason) && <p className="mt-2 text-xs text-muted-foreground">{loyaltyReasonLabel(booking.reason)}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {booking.canConfirm && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => { setAttended(false); setIncidentsReviewed(false); setClosing(booking); }}><CheckCircle2 className="mr-2 h-4 w-4" />Confirmar asistencia</Button>}
                {booking.canReconcile && <Button size="sm" disabled={busy !== null} onClick={() => void reconcile(booking)}>{busy === `reconcile-${booking.id}` ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}Conciliar y acreditar</Button>}
                {booking.canReverse && <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => { setReversalCode(booking.creditInvalid ? "cancelacion_reserva" : "correccion"); setReversalReason(""); setRefundConfirmed(false); setReversing(booking); }}><RotateCcw className="mr-2 h-4 w-4" />Anular abono</Button>}
              </div>
            </li>
          ))}</ul>}
        </section>

        <section aria-labelledby="loyalty-history-title">
          <h3 id="loyalty-history-title" className="flex items-center gap-2 font-heading text-lg text-foreground"><History className="h-5 w-5 text-primary" />Libro de movimientos</h3>
          {data.entries.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Todavía no hay movimientos.</p> : <ol className="mt-3 space-y-2">{data.entries.map((entry) => <li key={entry.id} className="rounded-lg border border-border p-3"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium text-foreground">{loyaltyEntryLabel(entry, true)}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(entry.occurredAt).toLocaleString("es-ES")}{entry.activity ? ` · ${entry.activity}` : ""}</p></div><span className={`font-heading text-lg ${entry.points > 0 ? "text-primary" : "text-foreground"}`}>{entry.points > 0 ? "+" : ""}{entry.points}</span></div><p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{entry.reason}</p></li>)}</ol>}
        </section>
        <p role="note" className="rounded-lg border border-border bg-background/40 p-3 text-xs leading-relaxed text-muted-foreground">No existen datos automáticos de reembolso. Una devolución total exige confirmación documentada del administrador; las parciales requieren revisión y, si procede, corrección manual. Estas acciones nunca modifican pagos.</p>
      </>}

      <Dialog open={closing !== null} onOpenChange={(open) => { if (!open && busy === null) setClosing(null); }}>
        <DialogContent className="border-border bg-card text-foreground"><DialogHeader><DialogTitle>Confirmar asistencia al cerrar</DialogTitle><DialogDescription>{closing?.activity}. Esta confirmación es independiente del pago.</DialogDescription></DialogHeader>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={attended} onChange={(event) => setAttended(event.target.checked)} />Confirmo expresamente que el titular o su grupo asistió a esta reserva.</label>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={incidentsReviewed} onChange={(event) => setIncidentsReviewed(event.target.checked)} />He revisado el cierre y no hay incidencias pendientes.</label>
          <p className="text-xs text-muted-foreground">Si está liquidada se abonan 10 puntos en total; si no, queda pendiente para conciliación. Nunca por participante ni por pago.</p>
          <DialogFooter><Button variant="outline" disabled={busy !== null} onClick={() => setClosing(null)}>Cancelar</Button><Button disabled={!attended || !incidentsReviewed || busy !== null} onClick={() => void confirmAttendance()}>{busy === "attendance" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Cerrar asistencia</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={adjusting} onOpenChange={(open) => { if (!open && busy === null) setAdjusting(false); }}>
        <DialogContent className="border-border bg-card text-foreground"><DialogHeader><DialogTitle>Ajuste o corrección motivada</DialogTitle><DialogDescription>Añade un movimiento nuevo; nunca edita ni borra el historial.</DialogDescription></DialogHeader>
          <Label htmlFor="loyalty-adjustment-points">Puntos (negativo para descontar)</Label><Input id="loyalty-adjustment-points" type="number" min={-1000} max={1000} value={adjustPoints} onChange={(event) => setAdjustPoints(event.target.value)} />
          <Label htmlFor="loyalty-adjustment-reason">Motivo documentado</Label><Textarea id="loyalty-adjustment-reason" maxLength={500} value={adjustReason} onChange={(event) => setAdjustReason(event.target.value)} placeholder="Explica el error o la corrección comprobada" />
          <DialogFooter><Button variant="outline" disabled={busy !== null} onClick={() => setAdjusting(false)}>Cancelar</Button><Button disabled={busy !== null || !Number.isInteger(Number(adjustPoints)) || Number(adjustPoints) === 0 || adjustReason.trim().length < 8} onClick={() => void saveAdjustment()}>Registrar ajuste</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reversing !== null} onOpenChange={(open) => { if (!open && busy === null) setReversing(null); }}>
        <DialogContent className="border-border bg-card text-foreground"><DialogHeader><DialogTitle>Anular el abono una única vez</DialogTitle><DialogDescription>Se añadirá una compensación de −10 puntos. No se modificará ningún pago.</DialogDescription></DialogHeader>
          <Label>Tipo de anulación</Label><Select value={reversalCode} onValueChange={(value) => { setReversalCode(value); setRefundConfirmed(false); }}><SelectTrigger aria-label="Tipo de anulación"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cancelacion_reserva">Cancelación de reserva</SelectItem><SelectItem value="cancelacion_salida">Cancelación de salida</SelectItem><SelectItem value="devolucion_total">Devolución total comprobada manualmente</SelectItem><SelectItem value="correccion">Corrección de un cierre erróneo</SelectItem></SelectContent></Select>
          <Label htmlFor="loyalty-reversal-reason">Documentación del motivo</Label><Textarea id="loyalty-reversal-reason" maxLength={500} value={reversalReason} onChange={(event) => setReversalReason(event.target.value)} />
          {reversalCode === "devolucion_total" && <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={refundConfirmed} onChange={(event) => setRefundConfirmed(event.target.checked)} />Confirmo que la devolución total ya se ha comprobado fuera del sistema.</label>}
          <DialogFooter><Button variant="outline" disabled={busy !== null} onClick={() => setReversing(null)}>Cancelar</Button><Button disabled={busy !== null || reversalReason.trim().length < 8 || (reversalCode === "devolucion_total" && !refundConfirmed)} onClick={() => void reverseCredit()}>Anular abono</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={redeeming} onOpenChange={(open) => { if (!open && busy === null) setRedeeming(false); }}>
        <DialogContent className="border-border bg-card text-foreground"><DialogHeader><DialogTitle>Registrar canje ya concedido</DialogTitle><DialogDescription>30 puntos = 5 € en otra reserva del mismo titular. Esta acción solo deja constancia.</DialogDescription></DialogHeader>
          <Label>Otra reserva del titular</Label><Select value={redemptionBooking} onValueChange={setRedemptionBooking}><SelectTrigger aria-label="Reserva del canje"><SelectValue placeholder="Selecciona una reserva" /></SelectTrigger><SelectContent>{redemptionTargets.map((booking) => <SelectItem key={booking.id} value={booking.id}>{booking.activity} · {formatCustomerBookingDate(booking.date)}</SelectItem>)}</SelectContent></Select>
          <Label htmlFor="loyalty-redemption-reason">Cómo se concedió el beneficio</Label><Textarea id="loyalty-redemption-reason" maxLength={500} value={redemptionReason} onChange={(event) => setRedemptionReason(event.target.value)} placeholder="Acuerdo y forma del beneficio manual" />
          <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={benefitGranted} onChange={(event) => setBenefitGranted(event.target.checked)} />Confirmo que ya he concedido manualmente el beneficio de 5 € en esa reserva.</label>
          <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={marginConfirmed} onChange={(event) => setMarginConfirmed(event.target.checked)} />He comprobado el margen y que no se acumula con otras ofertas.</label>
          <p className="text-xs text-muted-foreground">No altera importes, no genera cupones, no cobra y no envía comunicaciones.</p>
          <DialogFooter><Button variant="outline" disabled={busy !== null} onClick={() => setRedeeming(false)}>Cancelar</Button><Button disabled={busy !== null || !redemptionBooking || redemptionReason.trim().length < 8 || !benefitGranted || !marginConfirmed} onClick={() => void redeem()}>Confirmar canje</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
