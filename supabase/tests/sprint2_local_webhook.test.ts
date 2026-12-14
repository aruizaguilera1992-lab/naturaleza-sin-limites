import {assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {createClient} from 'npm:@supabase/supabase-js@2';
// Only explicit local runs: never reads repo .env or contacts an external provider.
Deno.test({name:'sprint 2: signed local webhook completes final payment once without seats or messages',ignore:Deno.env.get('RUN_SPRINT2_LOCAL')!=='true',fn:async()=>{
 const url=Deno.env.get('SUPABASE_URL')!;if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw Error('Local backend required');
 Deno.env.set('EMAIL_DELIVERY_MODE','disabled');Deno.env.set('PAYMENTS_SANDBOX_WEBHOOK_SECRET','local-sprint2-no-provider');
 const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
 const bookingId='20000000-0000-4000-8000-000000000022';
 let {data:pr}=await db.from('payment_requests').select('*').eq('booking_id',bookingId).eq('collection_final',true).eq('payment_channel','stripe').order('created_at',{ascending:false}).limit(1).maybeSingle();if(!pr){const {data,error}=await db.rpc('prepare_final_collection',{_booking_id:bookingId,_environment:'sandbox',_admin_user_id:'20000000-0000-4000-8000-000000000010'});if(error || !data?.ok)throw Error('Apply db/seed.sql in the local draft first');pr=data.request;}if(!pr)throw Error('Missing test payment');
 const realServe=Deno.serve;let handler:(req:Request)=>Promise<Response>;
 Deno.serve=((fn:any)=>{handler=fn;return {} as Deno.HttpServer;}) as typeof Deno.serve;
 const realFetch=globalThis.fetch;globalThis.fetch=(input,init)=>{const target=new URL(input instanceof Request?input.url:String(input));if(target.origin!==new URL(url).origin)throw Error('External provider forbidden');return realFetch(input,init);};
 try{
  await import('../functions/payments-webhook/index.ts');Deno.serve=realServe;
  const body=JSON.stringify({id:'evt_local_sprint2',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_local_sprint2',payment_intent:'pi_local_sprint2',payment_status:'paid',amount_total:pr.amount_cents,currency:'eur',livemode:false,metadata:{payment_request_token:pr.token,environment:'sandbox'}}}});
  const t=Math.floor(Date.now()/1000);const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('local-sprint2-no-provider'),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${t}.${body}`)))).map(x=>x.toString(16).padStart(2,'0')).join('');
  for(let i=0;i<2;i++){const r=await handler!(new Request(url+'/functions/v1/payments-webhook?env=sandbox',{method:'POST',headers:{'stripe-signature':`t=${t},v1=${sig}`},body}));assertEquals(r.status,200);await r.text();}
  const {data:summary}=await db.rpc('booking_payment_summary',{_booking_id:bookingId,_environment:'sandbox'});assertEquals(summary.balanceCents,0);assertEquals(summary.paidCents,8100);
  const {data:b}=await db.from('bookings').select('status').eq('id',bookingId).single();if(!b)throw Error('Missing booking');assertEquals(b.status,'confirmada');
  const {data:d}=await db.from('activity_dossiers').select('id').eq('booking_id',bookingId);if(!d)throw Error('Missing dossier read');assertEquals(d.length,0);
  const {data:logs}=await db.from('notification_log').select('status').eq('payment_request_id',pr.id);if(!logs)throw Error('Missing notifications');assertEquals(logs.every((x:any)=>x.status!=='enviado'),true);
 }finally{Deno.serve=realServe;globalThis.fetch=realFetch;}
}});
