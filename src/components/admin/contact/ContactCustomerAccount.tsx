import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

export function ContactCustomerAccount({ contactId, contactHasEmail, contactName, contactEmail, contactPhone, onChanged }: { contactId: string; contactHasEmail: boolean; contactName: string; contactEmail?: string | null; contactPhone?: string | null; onChanged?: () => void }) {
  const { toast } = useToast();
  const [data, setData] = useState<AccountData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [approval, setApproval] = useState<PendingRequest | null>(null);
  const [identityChecked, setIdentityChecked] = useState(false);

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
    } else {
      toast({ title: approve ? "Cuenta vinculada" : "Solicitud denegada", description: approve ? "El titular ya puede ver las reservas firmemente vinculadas a este contacto." : "No se ha concedido acceso." });
      if (approve) setApproval(null);
    }
    setBusy(null);
    await load();
    onChanged?.();
  };

  const revoke = async () => {
    if (!data.linked || !window.confirm("¿Desvincular esta cuenta? El cliente perderá el acceso a las reservas de este contacto. No se borrarán reservas, notas ni históricos.")) return;
    setBusy("revoke");
    const { data: result, error } = await supabase.rpc("admin_revoke_customer_link", { _link_id: data.linked.linkId });
    const ok = !error && result && typeof result === "object" && "ok" in result && result.ok === true;
    toast({ title: ok ? "Cuenta desvinculada" : "No se pudo desvincular", description: ok ? "El acceso del cliente ya está revocado. Los históricos permanecen intactos." : "Inténtalo de nuevo.", variant: ok ? undefined : "destructive" });
    setBusy(null);
    await load();
    onChanged?.();
  };

  const resolvePayment = async (requestId: string) => {
    setBusy(requestId);
    const { error } = await supabase.rpc("admin_resolve_customer_payment_request", { _request_id: requestId });
    toast({ title: error ? "No se pudo marcar" : "Solicitud marcada como atendida", variant: error ? "destructive" : undefined });
    setBusy(null);
    await load();
    onChanged?.();
  };

  return (
    <>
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
                      <Button size="sm" className="gap-2" disabled={busy !== null || Boolean(data.linked)} onClick={() => { setIdentityChecked(false); setApproval(request); }}><Link2 className="h-4 w-4" />Revisar identidad y vincular</Button>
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
    <Dialog open={approval !== null} onOpenChange={(open) => { if (!open && busy === null) setApproval(null); }}>
      <DialogContent className="max-w-2xl border-border bg-card text-foreground">
        <DialogHeader>
          <DialogTitle>Confirmar identidad antes de vincular</DialogTitle>
          <DialogDescription>Compara al solicitante identificado con el contacto de destino. Esta acción no se basa en coincidencias automáticas.</DialogDescription>
        </DialogHeader>
        {approval && <div className="grid gap-3 sm:grid-cols-2">
          <section className="rounded-lg border border-border bg-background/50 p-4"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contacto de destino</h3><p className="mt-2 font-medium text-foreground">{contactName}</p><p className="mt-1 break-all text-sm text-muted-foreground">{contactEmail || "Sin email registrado"}</p><p className="mt-1 text-sm text-muted-foreground">{contactPhone || "Sin teléfono registrado"}</p></section>
          <section className="rounded-lg border border-primary/40 bg-primary/5 p-4"><h3 className="text-xs font-semibold uppercase tracking-wide text-primary">Solicitante identificado</h3><p className="mt-2 font-medium text-foreground">{approval.requestedName}</p><p className="mt-1 break-all text-sm text-muted-foreground">{approval.email}</p><p className="mt-1 text-sm text-muted-foreground">{approval.requestedPhone || "Sin teléfono declarado"}</p></section>
        </div>}
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm text-foreground"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={identityChecked} onChange={(event) => setIdentityChecked(event.target.checked)} />He comprobado por un canal fiable que este solicitante es el titular del contacto de destino.</label>
        <DialogFooter className="gap-2 sm:space-x-0"><Button variant="outline" disabled={busy !== null} onClick={() => setApproval(null)}>Cancelar</Button><Button className="gap-2" disabled={!identityChecked || busy !== null} onClick={() => approval && void decide(approval.requestId, true)}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}Confirmar identidad y vincular</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
