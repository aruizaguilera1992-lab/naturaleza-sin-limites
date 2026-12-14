import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Link2, ShieldCheck, Unlink, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

type PendingRequest = {
  requestId: string;
  userId: string;
  email: string;
  requestedName: string;
  requestedPhone: string | null;
  createdAt: string;
};

type AccountData = {
  linked: null | {
    linkId: string;
    linkedAt: string;
    email: string;
    fullName: string;
    phone: string | null;
    interests: string[];
  };
  latest: null | { status: string; createdAt: string; decidedAt: string | null };
  pendingRequests: PendingRequest[];
  paymentRequests: { requestId: string; bookingId: string; activity: string; environment: string; createdAt: string }[];
};

const EMPTY: AccountData = { linked: null, latest: null, pendingRequests: [], paymentRequests: [] };
const STATE_LABEL: Record<string, string> = { pendiente: "Pendiente", vinculada: "Vinculada", denegada: "Denegada", desvinculada: "Desvinculada" };

export function ContactCustomerAccount({ contactId, contactHasEmail }: { contactId: string; contactHasEmail: boolean }) {
  const { toast } = useToast();
  const [data, setData] = useState<AccountData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: result, error } = await supabase.rpc("admin_get_contact_customer_account", { _contact_id: contactId });
    if (error || !result || typeof result !== "object" || !("ok" in result) || result.ok !== true) {
      toast({ title: "No se pudo consultar la cuenta de cliente", variant: "destructive" });
    } else setData(result as unknown as AccountData);
    setLoading(false);
  }, [contactId, toast]);

  useEffect(() => { void load(); }, [load]);

  const decide = async (requestId: string, approve: boolean) => {
    setBusy(requestId);
    const { data: result, error } = await supabase.rpc("admin_decide_customer_link", {
      _request_id: requestId,
      _contact_id: contactId,
      _approve: approve,
    });
    const code = result && typeof result === "object" && "reason" in result ? String(result.reason) : "";
    const ok = !error && result && typeof result === "object" && "ok" in result && result.ok === true;
    if (!ok) {
      const description = code === "account_already_linked" ? "Esa cuenta ya está vinculada a otro contacto. Revisa el vínculo existente antes de continuar."
        : code === "contact_already_linked" ? "Este contacto ya tiene una cuenta vinculada. Desvincúlala primero si corresponde."
          : code === "link_conflict" ? "Otra gestión acaba de crear un vínculo. Recarga y comprueba el estado."
            : "No se pudo completar la gestión. No se ha cambiado ningún acceso.";
      toast({ title: "Vinculación no realizada", description, variant: "destructive" });
    } else toast({ title: approve ? "Cuenta vinculada" : "Solicitud denegada", description: approve ? "El titular ya puede ver las reservas firmemente vinculadas a este contacto." : "No se ha concedido acceso." });
    setBusy(null);
    await load();
  };

  const revoke = async () => {
    if (!data.linked || !window.confirm("¿Desvincular esta cuenta? El cliente perderá el acceso a las reservas de este contacto. No se borrarán reservas, notas ni históricos.")) return;
    setBusy("revoke");
    const { data: result, error } = await supabase.rpc("admin_revoke_customer_link", { _link_id: data.linked.linkId });
    const ok = !error && result && typeof result === "object" && "ok" in result && result.ok === true;
    toast({ title: ok ? "Cuenta desvinculada" : "No se pudo desvincular", description: ok ? "El acceso del cliente ya está revocado. Los históricos permanecen intactos." : "Inténtalo de nuevo.", variant: ok ? undefined : "destructive" });
    setBusy(null);
    await load();
  };

  const resolvePayment = async (requestId: string) => {
    setBusy(requestId);
    const { error } = await supabase.rpc("admin_resolve_customer_payment_request", { _request_id: requestId });
    toast({ title: error ? "No se pudo marcar" : "Solicitud marcada como atendida", variant: error ? "destructive" : undefined });
    setBusy(null);
    await load();
  };

  return (
    <section aria-labelledby="customer-account" className="rounded-lg border border-border bg-background/40 p-4">
      <div className="flex items-start gap-3">
        <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <h3 id="customer-account" className="font-heading text-sm font-semibold uppercase tracking-wide text-foreground">Cuenta de cliente</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Comprueba la identidad del titular antes de vincular. Nunca se asocia por coincidencias de nombre, teléfono o email de reservas y pagos.</p>
        </div>
        {data.latest && <Badge variant="outline" className="ml-auto shrink-0">{STATE_LABEL[data.latest.status] ?? data.latest.status}</Badge>}
      </div>
      {!contactHasEmail && <p className="mt-3 rounded-md border border-primary/40 bg-primary/10 p-3 text-xs text-foreground">Este contacto no tiene email. La vinculación sigue siendo posible, pero debes comprobar la identidad por un canal fiable; el sistema no la deduce.</p>}
      {loading ? <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Consultando cuenta…</p> : (
        <div className="mt-4 space-y-4">
          {data.linked ? (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><ShieldCheck className="h-4 w-4 text-primary" />Cuenta vinculada</p>
              <p className="mt-2 break-all text-sm text-foreground">{data.linked.email}</p>
              <p className="mt-1 text-sm text-muted-foreground">{data.linked.fullName}{data.linked.phone ? ` · ${data.linked.phone}` : ""}</p>
              <p className="mt-1 text-xs text-muted-foreground">Vinculada el {new Date(data.linked.linkedAt).toLocaleString("es-ES")}</p>
              <Button variant="outline" size="sm" className="mt-3 gap-2" disabled={busy !== null} onClick={revoke}><Unlink className="h-4 w-4" />Desvincular y revocar acceso</Button>
            </div>
          ) : <p className="text-sm text-muted-foreground">No hay ninguna cuenta vinculada a este contacto.</p>}

          {data.pendingRequests.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Solicitudes pendientes de titulares identificados</h4>
              <ul className="mt-2 space-y-2">
                {data.pendingRequests.map((request) => (
                  <li key={request.requestId} className="rounded-lg border border-border p-3">
                    <p className="text-sm font-medium text-foreground">{request.requestedName}</p>
                    <p className="mt-1 break-all text-sm text-muted-foreground">{request.email}{request.requestedPhone ? ` · ${request.requestedPhone}` : ""}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Solicitada el {new Date(request.createdAt).toLocaleString("es-ES")}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" className="gap-2" disabled={busy !== null || Boolean(data.linked)} onClick={() => void decide(request.requestId, true)}><Link2 className="h-4 w-4" />Vincular a este contacto</Button>
                      <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void decide(request.requestId, false)}>Denegar</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.paymentRequests.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Enlaces de pago solicitados desde Mi cuenta</h4>
              <ul className="mt-2 space-y-2">{data.paymentRequests.map((request) => <li key={request.requestId} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm"><span className="min-w-0 flex-1 text-foreground">{request.activity} · {request.environment === "live" ? "entorno real" : "entorno de pruebas"}</span><Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void resolvePayment(request.requestId)}>Marcar atendida</Button></li>)}</ul>
              <p className="mt-2 text-xs text-muted-foreground">La solicitud no crea ni envía un cobro. Usa los controles existentes de la reserva si corresponde.</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
