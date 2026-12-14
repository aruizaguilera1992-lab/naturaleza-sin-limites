import { z } from 'npm:zod@3.23.8';
import { isEmail, type NotificationIntent } from '../_shared/email.ts';
import { renderBookingEmail } from '../_shared/bookingEmail.ts';
import { readBookingEmailContext } from '../_shared/bookingEmailContext.ts';
import { paymentsAllowed } from '../_shared/paymentSafety.ts';

export const CollectionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('final'), id: z.string().uuid(), environment: z.enum(['sandbox','live']), baseUrl: z.string().url(), sendEmail: z.boolean().default(false) }),
  z.object({ action: z.literal('external'), id: z.string().uuid(), environment: z.enum(['sandbox','live']), channel: z.enum(['bizum','efectivo']), amountCents: z.number().int().min(1).max(2000000), receivedAt: z.string().datetime({ offset: true }), reference: z.string().max(160).default(''), key: z.string().uuid(), confirmed: z.literal(true), baseUrl: z.string().url() }),
  z.object({ action: z.literal('receipt'), id: z.string().uuid(), paymentRequestId: z.string().uuid(), baseUrl: z.string().url() }),
]);
const PROJECT = 'e8067521-0f87-494a-b789-e89c9f7b9922';
export function collectionOrigin(value: string, environment: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw Error('invalid_origin');
  const live = url.origin === 'https://naturalezasinlimites.es' || url.origin === 'https://www.naturalezasinlimites.es';
  const preview = new RegExp(`^id-preview(?:-\\d+)?--${PROJECT}\\.lovable\\.app$`).test(url.hostname) || url.hostname === `${PROJECT}.lovableproject.com`;
  if (environment === 'live' ? !live : !preview) throw Error('environment_origin_mismatch');
  return url.origin;
}
export async function handleCollection(body: z.infer<typeof CollectionSchema>, db: any, adminId: string, send: (db: any, intent: NotificationIntent) => Promise<{status:string;error?:string}>) {
  let record: any, summary: any, reused = false;
  let environment = body.action === 'receipt' ? '' : body.environment;
  if (body.action === 'receipt') {
    const { data, error } = await db.from('payment_requests').select('*').eq('id',body.paymentRequestId).maybeSingle();
    if (error) return {status:500,body:{error:'server_error'}};
    if (!data?.collection_final || data.status !== 'pagado') return {status:409,body:{error:'receipt_unavailable'}};
    if (data.booking_id !== body.id) return {status:409,body:{error:'receipt_booking_mismatch'}};
    record = data; environment = data.environment;
  }
  if (!paymentsAllowed(environment,Deno.env.get('PAYMENTS_LIVE_ENABLED'))) return {status:403,body:{error:'environment_disabled'}};
  let origin: string;
  try { origin = collectionOrigin(body.baseUrl,environment); } catch { return {status:400,body:{error:'environment_origin_mismatch'}}; }
  if (body.action !== 'receipt') {
    const {data,error} = await db.rpc(body.action === 'final' ? 'prepare_final_collection' : 'record_external_collection', body.action === 'final' ? {
      _booking_id:body.id,_environment:environment,_admin_user_id:adminId,
    } : {
      _booking_id:body.id,_environment:environment,_admin_user_id:adminId,_channel:body.channel,_amount_cents:body.amountCents,_received_at:body.receivedAt,_reference:body.reference,_key:body.key,
    });
    if (error) return {status:500,body:{error:'server_error'}};
    if (!data?.ok) return {status:409,body:{error:data?.reason ?? 'unavailable'}};
    record = data.request; summary = data.summary; reused = Boolean(data.reused);
  }
  const url = `${origin}/pago/${record.token}`;
  let email: {status:string;error?:string} = {status:'no_solicitado'};
  if (body.action === 'receipt' || (body.action === 'final' && body.sendEmail)) {
    const {data:booking,error} = await db.from('bookings').select('email,payment_email,contact').eq('id',record.booking_id).maybeSingle();
    if (error) return {status:500,body:{error:'server_error'}};
    const recipient = [booking?.payment_email,booking?.email,booking?.contact].find(v => v && isEmail(v));
    if (!recipient) email = {status:'omitido',error:'La reserva no tiene email válido'};
    else {
      const context = await readBookingEmailContext(db,record.booking_id,record,body.action === 'receipt');
      email = await send(db,{
        kind:body.action === 'receipt' ? 'pago_recibido_cliente' : 'enlace_pago',
        dedupeKey:`${body.action === 'receipt' ? 'payment_received_customer' : 'payment_link'}:${record.id}`,
        recipients:[recipient],bookingId:record.booking_id,paymentRequestId:record.id,
        ...renderBookingEmail({...context,activity:context.activity ?? record.concept,collectionFinal:true,paymentChannel:record.payment_channel,variant:body.action === 'receipt' ? 'receipt' : 'payment_link',state:'pago_recibido',payUrl:url,sandbox:environment==='sandbox'}),
      });
    }
  }
  return {status:200,body:{ok:true,url,request:record,summary,reused,email}};
}
