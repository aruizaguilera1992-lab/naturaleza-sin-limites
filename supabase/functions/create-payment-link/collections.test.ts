import {assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {handleCreatePaymentLink} from './handler.ts';
import {collectionOrigin} from './collections.ts';
const id='20000000-0000-4000-8000-000000000022',origin='https://id-preview-3--e8067521-0f87-494a-b789-e89c9f7b9922.lovable.app';
Deno.test('cobro final ignora importe del navegador, autentica y no envía sin acción',async()=>{
 let rpcArgs:any, sends=0;
 const db:any={auth:{getUser:async()=>({data:{user:{id}}})},from:()=>{const q:any={select:()=>q,eq:()=>q,then:(fn:any)=>Promise.resolve({data:[{role:'admin'}]}).then(fn)};return q;},rpc:async(_name:string,args:any)=>{rpcArgs=args;return {data:{ok:true,request:{id,booking_id:id,token:'abcdef0123456789',amount_cents:8100,payment_channel:'stripe'},summary:{balanceCents:8100}}};}};
 const req=()=>new Request('http://localhost',{method:'POST',headers:{Authorization:'Bearer local','Content-Type':'application/json'},body:JSON.stringify({action:'final',id,environment:'sandbox',baseUrl:origin,amountCents:1})});
 const r=await handleCreatePaymentLink(req(),{db,send:async()=>{sends++;return {status:'enviado'};}});assertEquals(r.status,200);const data=await r.json();assertEquals(data.request.amount_cents,8100);assertEquals(rpcArgs._amount_cents,undefined);assertEquals(sends,0);
 db.auth.getUser=async()=>({data:{user:null}});const noAuth=await handleCreatePaymentLink(req(),{db});assertEquals(noAuth.status,401);await noAuth.text();
 db.auth.getUser=async()=>({data:{user:{id}}});db.from=()=>{const q:any={select:()=>q,eq:()=>q,then:(fn:any)=>Promise.resolve({data:[]}).then(fn)};return q;};const nonAdmin=await handleCreatePaymentLink(req(),{db});assertEquals(nonAdmin.status,403);await nonAdmin.text();
});
Deno.test('Bizum exige confirmación explícita antes de registrar',async()=>{let calls=0;const db:any={auth:{getUser:async()=>({data:{user:{id}}})},from:()=>{const q:any={select:()=>q,eq:()=>q,then:(fn:any)=>Promise.resolve({data:[{role:'admin'}]}).then(fn)};return q;},rpc:()=>{calls++;}};const r=await handleCreatePaymentLink(new Request('http://localhost',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'external',id,environment:'sandbox',channel:'bizum',amountCents:2000,receivedAt:'2026-12-14T10:00:00Z',key:id,baseUrl:origin,confirmed:false})}),{db});assertEquals(r.status,400);await r.text();assertEquals(calls,0);});
Deno.test('URL privada limita proyecto, HTTPS y entorno',()=>{assertEquals(collectionOrigin(origin,'sandbox'),origin);for(const [url,env] of [['https://evil.test','sandbox'],['http://localhost:8080','sandbox'],[origin,'live'],['https://naturalezasinlimites.es','sandbox']]){let rejected=false;try{collectionOrigin(url,env);}catch{rejected=true;}assertEquals(rejected,true);}assertEquals(collectionOrigin('https://naturalezasinlimites.es','live'),'https://naturalezasinlimites.es');});

Deno.test('recibo de otra reserva no puede enviar correo',async()=>{
 let sends=0;
 const db:any={auth:{getUser:async()=>({data:{user:{id}}})},from:(table:string)=>{const q:any={select:()=>q,eq:()=>q,then:(fn:any)=>Promise.resolve({data:[{role:'admin'}]}).then(fn),maybeSingle:async()=>({data:{id,booking_id:'20000000-0000-4000-8000-000000000021',collection_final:true,status:'pagado',environment:'sandbox'}})};return q;}};
 const r=await handleCreatePaymentLink(new Request('http://localhost',{method:'POST',headers:{Authorization:'Bearer local','Content-Type':'application/json'},body:JSON.stringify({action:'receipt',id,paymentRequestId:id,baseUrl:origin})}),{db,send:async()=>{sends++;return {status:'enviado'};}});
 assertEquals(r.status,409);assertEquals((await r.json()).error,'receipt_booking_mismatch');assertEquals(sends,0);
});
