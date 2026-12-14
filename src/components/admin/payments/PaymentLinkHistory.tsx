import { collectionBaseUrl } from "@/lib/collections";
import { useState } from "react";
import { Ban, CheckCircle2, Copy, Loader2, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  formatPaymentAmount,
  isPaymentLinkUsable,
  paymentBlockLabel,
  RETIREMENT_REASON_LABELS,
  suggestedRetirementReason,
  type PaymentRequest,
  type RetirementReason,
} from "@/lib/bookingPayments";

export function PaymentLinkHistory({
  payments,
  blockReasons,
  automaticDepositAvailable = true,
  onRetire,
  onCopied,
  onReceipt,
  channelBlocker,
}: {
  channelBlocker?: PaymentRequest;
  payments: PaymentRequest[];
  blockReasons: Record<string, string | null>;
  automaticDepositAvailable?: boolean;
  onRetire: (payment: PaymentRequest, reason: RetirementReason) => Promise<boolean>;
  onCopied: (message: string) => void;
  onReceipt?: (payment: PaymentRequest) => void;
}) {
  const [retiring, setRetiring] = useState<PaymentRequest | null>(null);
  const [reason, setReason] = useState<RetirementReason>("admin_retired");
  const [saving, setSaving] = useState(false);

  const copy = async (text: string, message: string) => {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    onCopied(message);
  };

  const startRetirement = (payment: PaymentRequest) => {
    setReason(suggestedRetirementReason(blockReasons[payment.id]));
    setRetiring(payment);
  };

  const confirmRetirement = async () => {
    if (!retiring) return;
    setSaving(true);
    const ok = await onRetire(retiring, reason);
    setSaving(false);
    if (ok) setRetiring(null);
  };

  return (
    <>
      {channelBlocker && <section role="alert" className="rounded-lg border border-destructive p-3 text-sm space-y-2">
        <p>No puedes registrar Bizum ni efectivo mientras exista un enlace pendiente de esta reserva. Retíralo de forma segura antes de cambiar de canal.</p>
        {(channelBlocker.stripe_session_id || channelBlocker.checkout_created_at) && <p>Checkout iniciado: si su estado es dudoso o hay un pago en proceso, la retirada seguirá bloqueada hasta verificarlo.</p>}
        {channelBlocker.kind !== "senal" ? <Button variant="outline" className="min-h-11" onClick={() => startRetirement(channelBlocker)}>Retirar enlace para cambiar de canal</Button> : <p>La señal inicial no se retira desde cobros finales; revisa su estado antes de registrar otro canal.</p>}
      </section>}
      {payments.length > 0 && (
        <div className="mt-2 space-y-2">
          {payments.map((payment) => {
            const reasonLoaded = Object.prototype.hasOwnProperty.call(blockReasons, payment.id);
            const serverReason = blockReasons[payment.id] ?? null;
            const reason = payment.retired_at || payment.status === "retirado"
              ? payment.retirement_reason ?? "retired"
              : serverReason;
            const usable = reasonLoaded && isPaymentLinkUsable(payment, serverReason, automaticDepositAvailable);
            const shownReason = !usable && payment.kind === "senal" && !automaticDepositAvailable && !reason
              ? "automatic_without_event"
              : reason;
            const origin = payment.collection_final ? collectionBaseUrl(window.location.origin, payment.environment) : window.location.origin;
            const url = `${origin}/pago/${payment.token}`;
            return (
              <div key={payment.id} className="rounded-lg border border-border bg-background/60 px-3 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-foreground">
                    {payment.status === "pagado" && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
                    <span className="break-words">{formatPaymentAmount(payment.amount_cents, payment.currency)} · {payment.concept} · {{stripe: "Stripe", bizum: "Bizum", efectivo: "Efectivo"}[payment.payment_channel ?? "stripe"]}</span>
                  </span>
                  <Badge variant={payment.status === "pagado" ? "default" : usable ? "outline" : "destructive"}>
                    {payment.status === "pagado" ? "Pagado" : usable ? "Pendiente" : payment.status === "retirado" ? "Retirado" : "Bloqueado"}
                  </Badge>
                </div>
                {payment.paid_at && <p className="mt-1 text-xs text-muted-foreground">Recibido: {new Date(payment.paid_at).toLocaleString("es-ES")}{payment.payment_reference ? ` · Ref. ${payment.payment_reference}` : ""}</p>}
                {shownReason && payment.status !== "pagado" && (
                  <p className="mt-2 text-xs text-muted-foreground">Motivo: {paymentBlockLabel(shownReason)}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {payment.status === "pagado" && onReceipt && <Button size="sm" variant="outline" className="min-h-11" onClick={() => onReceipt(payment)}>Ver recibo</Button>}
                  {usable && (
                    <>
                      <Button size="sm" variant="ghost" className="min-h-11 gap-1" onClick={() => void copy(url, "Enlace copiado")}>
                        <Copy className="h-3.5 w-3.5" /> Copiar enlace
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="min-h-11 gap-1"
                        onClick={() => void copy(
                          `¡Hola! ${payment.collection_final ? "Para abonar el importe pendiente" : "Para confirmar tu plaza"} (${payment.concept}) puedes pagar ${formatPaymentAmount(payment.amount_cents, payment.currency)} de forma segura aquí:\n${url}\n\nGracias, Naturaleza Sin Límites`,
                          "Mensaje para WhatsApp copiado",
                        )}
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Copiar para WhatsApp
                      </Button>
                    </>
                  )}
                  {payment.status === "pendiente" && !payment.retired_at && payment.kind !== "senal" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11 gap-1"
                      onClick={() => {
                        startRetirement(payment);
                      }}
                    >
                      <Ban className="h-3.5 w-3.5" /> Retirar enlace
                    </Button>
                  )}
                </div>
                {payment.status === "pagado" && payment.last_error?.startsWith("plazas:") && (
                  <p role="alert" className="mt-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-foreground">
                    <strong>Pago recibido sin plaza confirmada.</strong> Revisa la disponibilidad y resuelve la incidencia antes de confirmar la actividad al cliente.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={retiring !== null} onOpenChange={(open) => { if (!open && !saving) setRetiring(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Retirar este enlace de pago</DialogTitle>
            <DialogDescription>
              El historial se conserva. Si hay una sesión abierta o un pago en proceso, la retirada se bloqueará hasta verificar su estado.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="retirement-reason">Motivo de la retirada</Label>
            <Select value={reason} onValueChange={(value) => setReason(value as RetirementReason)}>
              <SelectTrigger id="retirement-reason" className="mt-1.5 min-h-11 text-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(RETIREMENT_REASON_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => setRetiring(null)}>Cancelar</Button>
            <Button variant="destructive" className="min-h-11" disabled={saving} onClick={() => void confirmRetirement()}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Ban className="mr-2 h-4 w-4" />}
              Confirmar retirada
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
