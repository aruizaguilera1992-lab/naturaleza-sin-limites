import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  ECONOMIC_STATE_LABELS,
  formatPaymentAmount,
  type BookingPaymentSummary,
} from "@/lib/bookingPayments";

export function EconomicStateBadge({ summary }: { summary: BookingPaymentSummary | null | undefined }) {
  const state = summary?.economicState ?? "revisar";
  const variant = state === "liquidada" ? "default" : state === "revisar" ? "destructive" : state === "parcial" ? "secondary" : "outline";
  return <Badge variant={variant}>{ECONOMIC_STATE_LABELS[state]}</Badge>;
}

const SOURCE_LABELS = {
  senal: "Total pactado en la señal original",
  salida: "Precio de la salida",
  ficha: "Ficha privada aceptada",
  ninguna: "Sin precio fiable",
} as const;

export function BookingEconomics({
  summary,
  compact = false,
}: {
  summary: BookingPaymentSummary | null | undefined;
  compact?: boolean;
}) {
  if (compact) {
    if (summary === undefined) {
      return <span className="mt-2 block text-xs text-muted-foreground">Cargando resumen económico…</span>;
    }
    return (
      <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <EconomicStateBadge summary={summary} />
        {!summary?.priceReliable ? (
          <span>Precio a confirmar{summary ? ` · Pagado ${formatPaymentAmount(summary.paidCents, summary.currency)}` : ""}</span>
        ) : (
          <span>
            Neto {formatPaymentAmount(summary.totalCents ?? 0, summary.currency)} · Pagado {formatPaymentAmount(summary.paidCents, summary.currency)} · {summary.balanceCents !== null && summary.balanceCents < 0 ? `Exceso ${formatPaymentAmount(Math.abs(summary.balanceCents), summary.currency)}` : `Saldo ${formatPaymentAmount(summary.balanceCents ?? 0, summary.currency)}`}
          </span>
        )}
      </span>
    );
  }

  const row = (label: string, value: string, strong = false) => (
    <div className="flex flex-wrap justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-heading font-bold text-foreground" : "text-foreground"}>{value}</dd>
    </div>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading font-semibold text-foreground">Resumen económico</h3>
        <EconomicStateBadge summary={summary} />
      </div>
      {!summary ? (
        <p role="alert" className="text-sm text-foreground">No se pudo cargar el resumen. Precio a confirmar; no se propone una señal automática.</p>
      ) : !summary.priceReliable ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium text-foreground">Precio a confirmar</p>
          <p className="text-muted-foreground">Pagado acumulado: <strong className="text-foreground">{formatPaymentAmount(summary.paidCents, summary.currency)}</strong>. No se calcula saldo ni se propone una señal automática.</p>
        </div>
      ) : (
        <dl className="space-y-1.5 text-sm">
          <div className="pb-1 text-xs text-muted-foreground">{SOURCE_LABELS[summary.priceSource]}</div>
          {summary.unitCents !== null && summary.participants ? row("Tarifa", `${formatPaymentAmount(summary.unitCents, summary.currency)} × ${summary.participants} pers.`) : null}
          {summary.discountCents ? row("Total antes del descuento", formatPaymentAmount(summary.grossCents ?? 0, summary.currency)) : null}
          {summary.discountCents ? row(`Descuento${summary.discountPercent ? ` (${summary.discountPercent} %)` : ""}`, `− ${formatPaymentAmount(summary.discountCents, summary.currency)}`) : null}
          {row("Total neto", formatPaymentAmount(summary.totalCents ?? 0, summary.currency), true)}
          {summary.depositCents !== null ? row("Señal original (incluida en el total)", formatPaymentAmount(summary.depositCents, summary.currency)) : null}
          {row("Pagado acumulado", formatPaymentAmount(summary.paidCents, summary.currency))}
          <div className="border-t border-border pt-1.5">
            {summary.balanceCents !== null && summary.balanceCents < 0
              ? row("Exceso pagado", formatPaymentAmount(Math.abs(summary.balanceCents), summary.currency), true)
              : row("Saldo pendiente", formatPaymentAmount(summary.balanceCents ?? 0, summary.currency), true)}
          </div>
        </dl>
      )}
      {summary?.reviewRequired && summary.priceReliable && (
        <p role="alert" className="mt-3 flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          Revisa los importes antes de crear o reenviar otro cobro.
        </p>
      )}
    </div>
  );
}
