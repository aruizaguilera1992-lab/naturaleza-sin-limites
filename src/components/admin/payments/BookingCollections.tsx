import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { CreditCard } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getStripeEnvironment } from '@/lib/stripe';
import { collectionBaseUrl, parseReceivedCents } from '@/lib/collections';
import { formatPaymentAmount, paymentBlockLabel, type BookingPaymentSummary, type PaymentRequest } from '@/lib/bookingPayments';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { BookingEconomics } from './BookingEconomics';
import { PaymentLinkHistory } from './PaymentLinkHistory';

type BookingCollectionsProps = { bookingId: string; date?: string | null; onChanged?: () => void };

export function BookingCollections(props: BookingCollectionsProps) {
  return <BookingCollectionsSession key={props.bookingId} {...props} />;
}

function BookingCollectionsSession({ bookingId, date, onChanged }: BookingCollectionsProps) {
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const lock = useRef(false);
  const [notice,setNotice] = useState('');
  const [link,setLink] = useState<{url:string;qr:string;amount:number;paid:boolean;id:string} | null>(null);
  const [channel,setChannel] = useState<'bizum'|'efectivo'|null>(null);
  const [amount,setAmount] = useState('');
  const [received,setReceived] = useState('');
  const [reference,setReference] = useState('');
  const [confirmed,setConfirmed] = useState(false);
  const key = useRef('');
  const queryClient = useQueryClient();
  let environment: 'sandbox'|'live'|undefined;
  try { environment = getStripeEnvironment(); } catch { /* show a closed gate */ }
  const query = useQuery({ queryKey:['collections',bookingId,environment], enabled:open && !!environment, refetchInterval: open ? 5000 : false,
    queryFn: async () => {
      const [s,p,r] = await Promise.all([
        supabase.rpc('booking_payment_summary',{_booking_id:bookingId,_environment:environment!}),
        supabase.from('payment_requests').select('*').eq('booking_id',bookingId).eq('environment',environment!).order('created_at',{ascending:false}).order('id',{ascending:false}),
        supabase.rpc('final_collection_reason',{_booking_id:bookingId,_environment:environment!}),
      ]);
      if (s.error || p.error || r.error) throw Error('No se pudieron comprobar los cobros de esta reserva.');
      const payments = p.data as PaymentRequest[];
      const reasons = await Promise.all(payments.map(async payment => {
        const result = await supabase.rpc('payment_request_block_reason',{_payment_request_id:payment.id});
        if (result.error) throw Error('No se pudo comprobar un enlace.');
        return [payment.id,result.data] as const;
      }));
      return {summary:s.data as unknown as BookingPaymentSummary,payments,reason:r.data as string|null,reasons:Object.fromEntries(reasons)};
    },
  });
  const refresh = async () => { await queryClient.invalidateQueries({queryKey:['collections',bookingId]}); };
  const invoke = async (body: Record<string,unknown>) => {
    const {data,error} = await supabase.functions.invoke('create-payment-link',{body});
    if (error || !data?.ok) {
      let reason = data?.error;
      try { reason = (await (error as {context?:Response})?.context?.json())?.error ?? reason; } catch { /* preserve code */ }
      throw Error(paymentBlockLabel(reason) || 'No se ha realizado la operación. Revisa el estado e inténtalo de nuevo.');
    }
    return data;
  };
  const run = async (action: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setBusy(true); setNotice('');
    try { await action(); } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo completar la operación.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const baseUrl = () => collectionBaseUrl(window.location.origin,environment!);
  const prepare = (sendEmail=false) => run(async () => {
    const data = await invoke({action:'final',id:bookingId,environment,baseUrl:baseUrl(),sendEmail});
    setLink({url:data.url,qr:await QRCode.toDataURL(data.url,{width:280,margin:4,errorCorrectionLevel:'M'}),amount:data.request.amount_cents,paid:false,id:data.request.id});
    setNotice(sendEmail ? data.email?.status === 'enviado' ? 'Enlace enviado por email.' : 'El enlace está preparado, pero el email no se ha enviado.' : 'Enlace privado preparado. No se ha iniciado ningún cargo.');
    await refresh();
  });
  const record = () => run(async () => {
    const cents = parseReceivedCents(amount);
    if (!channel || !confirmed || !cents || !received) throw Error('Confirma el dinero recibido e indica importe y fecha válidos.');
    if (!key.current) key.current = crypto.randomUUID();
    const data = await invoke({action:'external',id:bookingId,environment,channel,amountCents:cents,receivedAt:new Date(received).toISOString(),reference,key:key.current,confirmed:true,baseUrl:baseUrl()});
    setLink({url:data.url,qr:await QRCode.toDataURL(data.url,{width:280,margin:4}),amount:data.request.amount_cents,paid:true,id:data.request.id});
    setChannel(null); key.current=''; setConfirmed(false); setNotice('Dinero recibido registrado. No se ha enviado ningún correo.'); await refresh();
  });
  const payment = link && query.data?.payments.find(p => p.id === link.id);
  const paid = link?.paid || payment?.status === 'pagado';
  const linkUsable = Boolean(link && (paid || (payment && payment.status==='pendiente' && !query.data?.reasons[payment.id])));
  const gate = query.data?.reason;
  const stripeBelowMinimum = query.data?.summary.balanceCents != null && query.data.summary.balanceCents > 0 && query.data.summary.balanceCents < 50;
  const channelBlocker = query.data?.payments.find(p => p.status === 'pendiente' && !p.retired_at);
  const reset = () => {
    setNotice(''); setLink(null); setChannel(null); setAmount(''); setReceived('');
    setReference(''); setConfirmed(false); key.current = '';
  };
  return <>
    <Button type="button" variant="outline" className="min-h-11 gap-2" onClick={() => setOpen(true)}><CreditCard className="h-4 w-4" />Cobros{date && <span className="text-xs">· {date}</span>}</Button>
    <Dialog open={open} onOpenChange={value => {if (!busy) {setOpen(value); if (!value) {reset(); onChanged?.();}}}}>
      {open && <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>Cobros por reserva</DialogTitle><DialogDescription>{date ? `Salida: ${date}. ` : ''}Importes independientes por reserva. Entorno: {environment === 'live' ? 'real' : 'pruebas'}. No modifica la fecha ni las plazas.</DialogDescription></DialogHeader>
        {!environment && <p role="alert">Pagos no configurados; no se puede cobrar.</p>}
        {query.isLoading && <p role="status">Comprobando saldo…</p>}
        {query.error && <p role="alert">{query.error.message}</p>}
        {query.data && <>
          <BookingEconomics summary={query.data.summary} />
          {gate && <p role="alert" className="rounded-lg border border-destructive p-3 text-sm">Cobro final bloqueado: {paymentBlockLabel(gate)}</p>}
          <Button className="min-h-11" disabled={busy || !!gate || stripeBelowMinimum} onClick={() => void prepare()}>{query.data.summary.paidCents>0 ? 'Cobrar saldo' : 'Cobrar total'} · Stripe</Button>
          {stripeBelowMinimum && <p role="status" className="text-sm">{paymentBlockLabel('stripe_minimum')}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="min-h-11" disabled={busy || !!gate || !!channelBlocker} onClick={() => {setChannel('bizum');setConfirmed(false);setAmount('');setReceived(new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16));setReference('');key.current='';}}>Registrar Bizum</Button>
            <Button variant="outline" className="min-h-11" disabled={busy || !!gate || !!channelBlocker} onClick={() => {setChannel('efectivo');setConfirmed(false);setAmount('');setReceived(new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16));setReference('');key.current='';}}>Registrar efectivo</Button>
          </div>
          {channel && <section aria-label="Dinero ya recibido" className="space-y-3 rounded-xl border border-border p-3">
            <p className="font-semibold">Registrar {channel === 'bizum' ? 'Bizum' : 'efectivo'}</p>
            <label className="block text-sm">Importe recibido (€)<Input aria-label="Importe recibido (€)" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} disabled={busy} /></label>
            <label className="block text-sm">Fecha de recepción<Input aria-label="Fecha de recepción" type="datetime-local" value={received} onChange={e=>setReceived(e.target.value)} disabled={busy} /></label>
            <label className="block text-sm">Referencia opcional<Input aria-label="Referencia opcional" value={reference} maxLength={160} onChange={e=>setReference(e.target.value)} disabled={busy} /></label>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy} />Confirmo que este dinero ya se ha recibido</label>
            <div className="flex flex-wrap gap-2"><Button disabled={busy || !confirmed || !!gate || !!channelBlocker} className="min-h-11" onClick={() => void record()}>Confirmar registro</Button><Button variant="ghost" disabled={busy} onClick={() => setChannel(null)}>Cancelar</Button></div>
          </section>}
          {link && <section className="space-y-3 rounded-xl border border-primary p-3 text-center" aria-label="Enlace y QR de cobro">
            <p className="text-xl font-bold">{formatPaymentAmount(link.amount)} · {paid ? 'Pagado' : linkUsable ? 'Pendiente' : 'Enlace bloqueado'}</p>
            {linkUsable && <><img src={link.qr} alt="QR del enlace privado de pago" className="mx-auto h-56 w-56" /><p className="break-all text-xs text-muted-foreground">{link.url}</p>
              <div className="flex flex-wrap justify-center gap-2"><Button variant="outline" className="min-h-11" onClick={() => void run(async () => {await navigator.clipboard.writeText(link.url);setNotice('Enlace copiado.');})}>Copiar enlace</Button>
                <Button variant="outline" className="min-h-11" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${paid ? 'Recibo' : 'Pago'} de ${formatPaymentAmount(link.amount)} · Naturaleza Sin Límites\n${link.url}`)}`,'_blank','noopener,noreferrer')}>WhatsApp</Button>
                <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => paid ? void run(async () => {const d=await invoke({action:'receipt',id:bookingId,paymentRequestId:link.id,baseUrl:baseUrl()});setNotice(d.email?.status==='enviado'?'Recibo enviado.':'No se ha enviado el recibo: '+(d.email?.error ?? 'revisa Notificaciones'));}) : void prepare(true)}>{paid ? 'Enviar recibo por email' : 'Enviar enlace por email'}</Button>
              </div></>}
          </section>}
          <h3 className="font-semibold">Historial</h3>
          {query.data.payments.length===0 && <p className="text-sm text-muted-foreground">Sin pagos ni enlaces en este entorno.</p>}
          <PaymentLinkHistory channelBlocker={channelBlocker} onReceipt={p => void run(async () => {const url = `${baseUrl()}/pago/${p.token}`;setLink({url,qr:await QRCode.toDataURL(url,{width:280,margin:4}),amount:p.amount_cents,paid:true,id:p.id});})} payments={query.data.payments} blockReasons={query.data.reasons} onCopied={setNotice} onRetire={async (p,reason) => {let ok=false;await run(async () => {await invoke({action:'retire',paymentRequestId:p.id,reason});setNotice('Enlace retirado; ya puedes cambiar de canal.');await refresh();ok=true;});return ok;}} />
        </>}
        {notice && <p role="status" className="rounded-lg bg-muted p-3 text-sm">{notice}</p>}
      </DialogContent>}
    </Dialog>
  </>;
}
