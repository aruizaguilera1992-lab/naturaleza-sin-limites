import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {beforeEach,describe,it,expect,vi} from 'vitest';
import {BookingCollections} from './BookingCollections';
import {useState} from 'react';
const mock=vi.hoisted(()=>({invoke:vi.fn(),reason:null as string|null,payments:[] as unknown[],summary:{priceReliable:true,paidCents:2700,balanceCents:6300,totalCents:9000,grossCents:9000,discountCents:0,discountPercent:0,reviewRequired:false,economicState:'parcial',currency:'eur',priceSource:'senal',depositCents:2700,unitCents:null,participants:1}}));
vi.mock('@/lib/stripe',()=>({getStripeEnvironment:()=> 'sandbox'}));
vi.mock('qrcode',()=>({default:{toDataURL:async()=> 'data:image/png;base64,AA'}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:mock.invoke},rpc:async(name:string)=>({data:name==='booking_payment_summary'?mock.summary:name==='final_collection_reason'?mock.reason:null,error:null}),from:()=>{let bookingId:string;const q:any={select:()=>q,eq:(field:string,value:string)=>{if(field==='booking_id')bookingId=value;return q;},order:()=>q,then:(fn:any)=>Promise.resolve({data:mock.payments.filter((p:any)=>p.booking_id===bookingId),error:null}).then(fn)};return q;}}}));
const open=()=>fireEvent.click(screen.getByRole('button',{name:'Cobros'}));
function setup(onChanged=vi.fn()){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><BookingCollections bookingId="20000000-0000-4000-8000-000000000021" onChanged={onChanged}/></QueryClientProvider>);return onChanged;}
beforeEach(()=>{mock.invoke.mockReset();mock.reason=null;mock.payments=[];});
describe('Cobros móviles',()=>{
 it('doble clic crea una sola petición sin importe navegador y conserva el diálogo al refrescar',async()=>{let finish:(value:unknown)=>void;mock.invoke.mockReturnValue(new Promise(r=>{finish=r;}));const changed=setup();open();const charge=await screen.findByRole('button',{name:'Cobrar saldo · Stripe'});fireEvent.click(charge);fireEvent.click(charge);expect(mock.invoke).toHaveBeenCalledTimes(1);expect(mock.invoke.mock.calls[0][1].body).not.toHaveProperty('amountCents');mock.payments=[{id:'p1',booking_id:'20000000-0000-4000-8000-000000000021',token:'abcdef0123456789',amount_cents:6300,currency:'eur',concept:'Saldo',status:'pendiente',environment:'sandbox',collection_final:true,created_at:'2026-12-14T10:00:00Z'}];finish!({data:{ok:true,url:'https://id-preview-3--e8067521-0f87-494a-b789-e89c9f7b9922.lovable.app/pago/abcdef0123456789',request:{id:'p1',amount_cents:6300}}});await screen.findByRole('img',{name:'QR del enlace privado de pago'});expect(changed).not.toHaveBeenCalled();expect(screen.getByRole('dialog')).toBeInTheDocument();});
 it('cancelada impide cobrar y registrar dinero y explica el motivo',async()=>{mock.reason='booking_cancelled';setup();open();await screen.findByText('Cobro final bloqueado: Reserva cancelada');expect(screen.getByRole('button',{name:'Cobrar saldo · Stripe'})).toBeDisabled();expect(screen.getByRole('button',{name:'Registrar Bizum'})).toBeDisabled();expect(screen.getByRole('button',{name:'Registrar efectivo'})).toBeDisabled();expect(mock.invoke).not.toHaveBeenCalled();});
 it('Bizum no se registra sin confirmación expresa',async()=>{setup();open();fireEvent.click(await screen.findByRole('button',{name:'Registrar Bizum'}));fireEvent.change(screen.getByLabelText('Importe recibido (€)'),{target:{value:'20,00'}});expect(screen.getByRole('button',{name:'Confirmar registro'})).toBeDisabled();expect(mock.invoke).not.toHaveBeenCalled();});
});

const bookingA='20000000-0000-4000-8000-000000000021',bookingB='20000000-0000-4000-8000-000000000022';
const pending=()=>({id:'p1',booking_id:bookingA,token:'abcdef0123456789',amount_cents:6300,currency:'eur',concept:'Saldo',kind:'manual',status:'pendiente',environment:'sandbox',collection_final:true,created_at:'2026-12-14T10:00:00Z'});
let changeBooking:()=>void;
function SwitchBookings(){const [id,setId]=useState(bookingA);changeBooking=()=>setId(bookingB);return <BookingCollections bookingId={id}/>;}
function setupSwitch(){render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><SwitchBookings/></QueryClientProvider>);}
describe('aislamiento y cambio de canal',()=>{
 it('al cambiar de reserva no conserva formulario, referencia ni confirmación',async()=>{
  setupSwitch();open();fireEvent.click(await screen.findByRole('button',{name:'Registrar efectivo'}));
  fireEvent.change(screen.getByLabelText('Importe recibido (€)'),{target:{value:'0,25'}});
  fireEvent.change(screen.getByLabelText('Referencia opcional'),{target:{value:'referencia de A'}});
  fireEvent.click(screen.getByLabelText('Confirmo que este dinero ya se ha recibido'));
  act(()=>changeBooking());expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  open();fireEvent.click(await screen.findByRole('button',{name:'Registrar efectivo'}));
  expect(screen.getByLabelText('Importe recibido (€)')).toHaveValue('');expect(screen.getByLabelText('Referencia opcional')).toHaveValue('');
  expect(screen.getByLabelText('Confirmo que este dinero ya se ha recibido')).not.toBeChecked();expect(mock.invoke).not.toHaveBeenCalled();
 });
 it('cerrar limpia QR, enlace y aviso aunque el historial de esa reserva permanece',async()=>{
  mock.payments=[pending()];mock.invoke.mockResolvedValue({data:{ok:true,url:'https://id-preview-3--e8067521-0f87-494a-b789-e89c9f7b9922.lovable.app/pago/abcdef0123456789',request:{id:'p1',amount_cents:6300}}});
  setup();open();fireEvent.click(await screen.findByRole('button',{name:'Cobrar saldo · Stripe'}));await screen.findByRole('img',{name:'QR del enlace privado de pago'});
  await waitFor(()=>expect(screen.getByRole('button',{name:'Enviar enlace por email'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'Close'}));open();await screen.findByRole('button',{name:'Cobrar saldo · Stripe'});
  expect(screen.queryByRole('img')).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Enviar enlace por email'})).not.toBeInTheDocument();expect(screen.queryByText('Enlace privado preparado. No se ha iniciado ningún cargo.')).not.toBeInTheDocument();
 });
 it('una respuesta tardía de A no muestra QR ni permite email en B',async()=>{
  let finish:(value:unknown)=>void;mock.invoke.mockReturnValue(new Promise(r=>finish=r));setupSwitch();open();fireEvent.click(await screen.findByRole('button',{name:'Cobrar saldo · Stripe'}));
  act(()=>changeBooking());open();await screen.findByRole('button',{name:'Cobrar saldo · Stripe'});
  finish!({data:{ok:true,url:'https://id-preview-3--e8067521-0f87-494a-b789-e89c9f7b9922.lovable.app/pago/abcdef0123456789',request:{id:'p1',amount_cents:6300}}});
  await waitFor(()=>expect(screen.queryByRole('button',{name:'Enviar enlace por email'})).not.toBeInTheDocument());expect(screen.queryByRole('img')).not.toBeInTheDocument();expect(mock.invoke).toHaveBeenCalledTimes(1);
 });
 it('enlace pendiente bloquea otros canales y ofrece retirada segura; después permite registrar',async()=>{
  mock.payments=[pending()];mock.invoke.mockImplementation(async()=>{mock.payments=[];return {data:{ok:true}};});setup();open();await screen.findByRole('button',{name:'Retirar enlace para cambiar de canal'});
  expect(screen.getByRole('button',{name:'Registrar Bizum'})).toBeDisabled();expect(screen.getByRole('button',{name:'Registrar efectivo'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Retirar enlace para cambiar de canal'}));fireEvent.click(screen.getByRole('button',{name:'Confirmar retirada'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Registrar efectivo'})).toBeEnabled());expect(mock.invoke.mock.calls[0][1].body).toEqual({action:'retire',paymentRequestId:'p1',reason:'admin_retired'});
 });
 it('Checkout dudoso sigue bloqueado cuando la retirada no puede verificarlo',async()=>{
  mock.payments=[{...pending(),checkout_created_at:'2026-12-14T10:00:00Z'}];mock.invoke.mockResolvedValue({data:{ok:false,error:'payment_status_unverified'}});setup();open();fireEvent.click(await screen.findByRole('button',{name:'Retirar enlace para cambiar de canal'}));
  fireEvent.click(screen.getByRole('button',{name:'Confirmar retirada'}));await screen.findByText('No se pudo verificar la sesión Stripe; no se ha retirado el enlace');expect(screen.getByText('Registrar efectivo').closest('button')).toBeDisabled();expect(screen.getByRole('button',{name:'Confirmar retirada'})).toBeInTheDocument();
 });
});

it('cerrar reinicia importe, fecha, referencia y confirmación en la misma reserva',async()=>{
 setup();open();fireEvent.click(await screen.findByRole('button',{name:'Registrar efectivo'}));
 fireEvent.change(screen.getByLabelText('Importe recibido (€)'),{target:{value:'0,25'}});
 fireEvent.change(screen.getByLabelText('Referencia opcional'),{target:{value:'referencia anterior'}});
 fireEvent.click(screen.getByLabelText('Confirmo que este dinero ya se ha recibido'));
 fireEvent.click(screen.getByRole('button',{name:'Close'}));open();await screen.findByRole('button',{name:'Registrar efectivo'});
 expect(screen.queryByRole('region',{name:'Dinero ya recibido'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Registrar efectivo'}));
 expect(screen.getByLabelText('Importe recibido (€)')).toHaveValue('');expect(screen.getByLabelText('Referencia opcional')).toHaveValue('');expect(screen.getByLabelText('Confirmo que este dinero ya se ha recibido')).not.toBeChecked();expect(mock.invoke).not.toHaveBeenCalled();
});

it('saldo de 25 céntimos bloquea Stripe pero permite registrar dinero recibido',async()=>{
 const original=mock.summary.balanceCents;mock.summary.balanceCents=25;
 try {setup();open();await screen.findByText('Saldo inferior al mínimo de Stripe (0,50 €); registra el dinero recibido por otro canal');expect(screen.getByRole('button',{name:'Cobrar saldo · Stripe'})).toBeDisabled();expect(screen.getByRole('button',{name:'Registrar efectivo'})).toBeEnabled();expect(screen.getByRole('button',{name:'Registrar Bizum'})).toBeEnabled();} finally {mock.summary.balanceCents=original;}
});
