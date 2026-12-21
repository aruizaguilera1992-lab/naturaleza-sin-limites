import { useCallback, useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, CreditCard, Loader2, LogOut, Mountain, RefreshCw, Save, ShieldCheck, UserRound, Users } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AccessLayout } from "@/components/auth/AccessLayout";
import { CustomerLoyalty } from "@/components/account/CustomerLoyalty";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { getStripeEnvironment } from "@/lib/stripe";
import { formatPaymentAmount, type PaymentEnvironment } from "@/lib/bookingPayments";
import { CUSTOMER_BOOKING_STATUS, CUSTOMER_INTERESTS, CUSTOMER_PAYMENT_BLOCK_COPY, customerPaymentBlockReason, formatCustomerBookingDate, isUpcomingCustomerBooking, type CustomerAccount, type CustomerBooking } from "@/lib/customerAccount";

const LINK_COPY: Record<string, { title: string; body: string }> = {
  sin_solicitud: { title: "Vincula tu historial", body: "Si ya has contactado o reservado, puedes pedir la vinculación. Antonio comprobará tu identidad antes de darte acceso; no se hace por coincidencias automáticas." },
  pendiente: { title: "Vinculación solicitada", body: "Tu solicitud está pendiente de comprobación. Todavía no se muestra ninguna reserva del CRM." },
  vinculada: { title: "Cuenta vinculada", body: "Solo ves las reservas unidas firmemente a tu ficha de cliente por administración." },
  denegada: { title: "Solicitud no aprobada", body: "No se ha concedido acceso. Si crees que hay un error, contacta con Antonio para revisar tu identidad antes de volver a solicitarla." },
  desvinculada: { title: "Cuenta desvinculada", body: "El acceso anterior está revocado. Puedes solicitar una nueva revisión, pero las reservas no aparecerán hasta que administración la apruebe." },
};

export default function MiCuenta() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [environment, setEnvironment] = useState<PaymentEnvironment | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requestingLink, setRequestingLink] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: "", phone: "", interests: [] as string[] });
  const requestGeneration = useRef(0);

  const clearPrivateState = useCallback(() => {
    requestGeneration.current++;
    queryClient.clear();
    setAccount(null);
    setBookings([]);
    setForm({ fullName: "", phone: "", interests: [] });
    setError(null);
  }, [queryClient]);

  const load = useCallback(async () => {
    const generation = ++requestGeneration.current;
    setLoading(true);
    setError(null);
    let env: PaymentEnvironment | null = null;
    try { env = getStripeEnvironment(); } catch { /* La cuenta funciona aunque los pagos no estén configurados. */ }
    setEnvironment(env);
    const { data: rawAccount, error: accountError } = await supabase.rpc("get_my_customer_account");
    if (generation !== requestGeneration.current) return;
    if (accountError || !rawAccount || typeof rawAccount !== "object" || !("ok" in rawAccount) || rawAccount.ok !== true) {
      const reason = rawAccount && typeof rawAccount === "object" && "reason" in rawAccount ? String(rawAccount.reason) : "";
      setAccount(null);
      setBookings([]);
      setError(reason === "email_unverified" ? "Tu correo todavía no está verificado. Por seguridad, no se puede abrir el área personal." : "No se pudo cargar tu área personal. Inténtalo de nuevo.");
      setLoading(false);
      return;
    }
    const nextAccount = rawAccount as unknown as CustomerAccount;
    setAccount(nextAccount);
    setForm({ fullName: nextAccount.profile.fullName, phone: nextAccount.profile.phone ?? "", interests: nextAccount.profile.interests });
    if (env) {
      const { data: rawBookings, error: bookingError } = await supabase.rpc("get_my_customer_bookings", { _environment: env });
      if (generation !== requestGeneration.current) return;
      if (bookingError || !rawBookings || typeof rawBookings !== "object" || !("ok" in rawBookings) || rawBookings.ok !== true) {
        setBookings([]);
        setError("Tu perfil está disponible, pero no se pudieron cargar las reservas. No se ha creado ningún cobro.");
      } else {
        const rows = "bookings" in rawBookings && Array.isArray(rawBookings.bookings) ? rawBookings.bookings : [];
        setBookings(rows as unknown as CustomerBooking[]);
      }
    } else setBookings([]);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      const nextId = !authError && data.user ? data.user.id : null;
      setUserId((current) => {
        if (current !== nextId) clearPrivateState();
        return nextId;
      });
      setChecking(false);
      if (nextId) await load();
    };
    void verify();
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        clearPrivateState();
        setUserId(null);
        setChecking(false);
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        setTimeout(() => { if (active) void verify(); }, 0);
      }
    });
    return () => { active = false; requestGeneration.current++; subscription.subscription.unsubscribe(); };
  }, [clearPrivateState, load]);

  const saveProfile = async () => {
    setSaving(true);
    const { data, error: saveError } = await supabase.rpc("update_my_customer_profile", {
      _full_name: form.fullName,
      _phone: form.phone || null,
      _interests: form.interests,
    });
    const ok = !saveError && data && typeof data === "object" && "ok" in data && data.ok === true;
    toast({ title: ok ? "Perfil guardado" : "Revisa los datos", description: ok ? "Tu nombre, teléfono e intereses se han actualizado." : "Escribe un nombre válido y revisa el teléfono. El correo verificado no se puede cambiar aquí.", variant: ok ? undefined : "destructive" });
    setSaving(false);
    if (ok) await load();
  };

  const requestLink = async () => {
    setRequestingLink(true);
    const { data, error: requestError } = await supabase.rpc("request_customer_contact_link");
    const ok = !requestError && data && typeof data === "object" && "ok" in data && data.ok === true;
    toast({ title: ok ? "Solicitud enviada" : "No se pudo solicitar", description: ok ? "Administración comprobará tu identidad antes de vincular la cuenta. No se ha concedido acceso todavía." : "Guarda primero tu nombre y vuelve a intentarlo.", variant: ok ? undefined : "destructive" });
    setRequestingLink(false);
    if (ok) await load();
  };

  const requestPayment = async (booking: CustomerBooking) => {
    const block = customerPaymentBlockReason(booking);
    if (!environment || block || paymentBusy) {
      if (block) toast({ title: "Pago no disponible", description: CUSTOMER_PAYMENT_BLOCK_COPY[block], variant: "destructive" });
      return;
    }
    setPaymentBusy(booking.id);
    const { data, error: requestError } = await supabase.rpc("request_customer_payment_link", { _booking_id: booking.id, _environment: environment });
    const ok = !requestError && data && typeof data === "object" && "ok" in data && data.ok === true;
    toast({ title: ok ? "Solicitud registrada" : "No se pudo registrar", description: ok ? "Administración la verá en tu ficha. No se ha creado, enviado ni cargado ningún pago." : "No se ha creado ningún cargo. Actualiza la página o contacta con el equipo.", variant: ok ? undefined : "destructive" });
    setPaymentBusy(null);
    if (ok) await load();
  };

  const signOut = async () => {
    clearPrivateState();
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      toast({ title: "No se pudo cerrar sesión", description: "Inténtalo de nuevo.", variant: "destructive" });
      return;
    }
    setUserId(null);
    navigate("/mi-cuenta", { replace: true });
  };

  if (checking) return <main className="flex min-h-dvh items-center justify-center bg-background" role="status"><Loader2 className="h-7 w-7 animate-spin text-primary" /><span className="sr-only">Comprobando tu sesión</span></main>;
  if (!userId) return <><Helmet><title>Mi cuenta | Naturaleza Sin Límites</title><meta name="robots" content="noindex" /></Helmet><AccessLayout title="Mi cuenta" description="Tu perfil voluntario para consultar tus próximas salidas y tu historial. Reservar sin cuenta sigue estando disponible."><Button className="w-full gap-2" onClick={() => navigate("/login?next=/mi-cuenta")}><UserRound className="h-4 w-4" />Identificarme con Google</Button><p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">Usaremos tu correo verificado para identificar la sesión. Nunca se vinculan reservas automáticamente por ese correo.</p></AccessLayout></>;

  const upcoming = bookings.filter((booking) => isUpcomingCustomerBooking(booking));
  const history = bookings.filter((booking) => !isUpcomingCustomerBooking(booking));
  const linkCopy = LINK_COPY[account?.linkStatus ?? "sin_solicitud"] ?? LINK_COPY.sin_solicitud;

  return (
    <div className="min-h-screen bg-background">
      <Helmet><title>Mi cuenta | Naturaleza Sin Límites</title><meta name="description" content="Perfil y reservas vinculadas de Naturaleza Sin Límites." /><meta name="robots" content="noindex" /></Helmet>
      <Navbar />
      <main className="container mx-auto max-w-6xl px-4 pb-20 pt-48 sm:px-6 lg:pt-40">
        <header className="border-b border-border pb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary">Mi cuenta</p>
          <h1 className="mt-3 font-heading text-4xl font-extrabold text-foreground sm:text-5xl">Tu próxima aventura, más cerca.</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">Gestiona tu perfil y consulta únicamente las reservas que administración ha vinculado a tu cuenta.</p>
          <div className="mt-5 flex flex-wrap gap-3"><Button variant="outline" className="gap-2" disabled={loading} onClick={() => void load()}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Actualizar</Button><Button variant="ghost" className="gap-2" onClick={() => void signOut()}><LogOut className="h-4 w-4" />Cerrar sesión</Button></div>
        </header>
        {error && <div role="alert" className="mt-6 rounded-lg border border-destructive bg-card p-4 text-sm text-foreground">{error}</div>}
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.35fr)]">
          <div className="space-y-6">
            <section aria-labelledby="profile-title" className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-center gap-3"><UserRound className="h-5 w-5 text-primary" /><h2 id="profile-title" className="font-heading text-xl text-foreground">Tu perfil</h2></div>
              <div className="mt-5 space-y-4">
                <div><Label htmlFor="account-name">Nombre y apellidos</Label><Input id="account-name" className="mt-1.5 text-foreground" autoComplete="name" maxLength={120} value={form.fullName} onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))} /></div>
                <div><Label htmlFor="account-email">Correo verificado</Label><Input id="account-email" className="mt-1.5 text-muted-foreground" type="email" readOnly aria-readonly="true" value={account?.email ?? ""} /><p className="mt-1 text-xs text-muted-foreground">Procede de tu sesión segura y no se edita desde este perfil.</p></div>
                <div><Label htmlFor="account-phone">Teléfono <span className="font-normal text-muted-foreground">(opcional)</span></Label><Input id="account-phone" className="mt-1.5 text-foreground" type="tel" autoComplete="tel" maxLength={30} value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} /></div>
                <fieldset><legend className="text-sm font-medium text-foreground">Intereses</legend><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{CUSTOMER_INTERESTS.map(([value, label]) => <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground"><input type="checkbox" className="h-4 w-4 accent-primary" checked={form.interests.includes(value)} onChange={(event) => setForm((current) => ({ ...current, interests: event.target.checked ? [...current.interests, value] : current.interests.filter((interest) => interest !== value) }))} />{label}</label>)}</div></fieldset>
                <Button className="w-full gap-2" disabled={saving || form.fullName.trim().length < 2} onClick={() => void saveProfile()}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar perfil</Button>
                <p className="text-xs leading-relaxed text-muted-foreground">Usamos estos datos para tu área personal y la gestión de tus actividades. No suponen consentimiento de newsletter ni publicidad. Consulta la <Link to="/privacidad" className="text-primary underline">política de privacidad</Link>.</p>
              </div>
            </section>
            <section aria-labelledby="link-title" className="rounded-xl border border-primary/30 bg-primary/5 p-5 sm:p-6">
              <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-primary" /><h2 id="link-title" className="font-heading text-lg text-foreground">{linkCopy.title}</h2></div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{linkCopy.body}</p>
              {account?.linkStatus !== "vinculada" && account?.linkStatus !== "pendiente" && <Button variant="outline" className="mt-4 w-full" disabled={requestingLink || form.fullName.trim().length < 2} onClick={() => void requestLink()}>{requestingLink ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Solicitar vinculación</Button>}
            </section>
          </div>
          <div className="space-y-8">
            {account?.linkStatus === "vinculada" && <CustomerLoyalty environment={environment} />}
            <BookingSection title="Próximas salidas" icon={<CalendarDays className="h-5 w-5 text-primary" />} bookings={upcoming} empty="No tienes próximas salidas vinculadas." environment={environment} paymentBusy={paymentBusy} onRequestPayment={requestPayment} />
            <BookingSection title="Historial" icon={<Mountain className="h-5 w-5 text-primary" />} bookings={history} empty="Tu historial aparecerá aquí cuando administración vincule tus reservas." environment={environment} paymentBusy={paymentBusy} onRequestPayment={requestPayment} />
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-heading text-lg text-foreground">¿Otra aventura?</h2><p className="mt-1 text-sm text-muted-foreground">Consulta el calendario o repite una experiencia. La reserva de invitados sigue disponible.</p></div><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/calendario">Ver salidas</Link></Button><Button asChild><Link to="/actividades">Consultar actividades</Link></Button></div></div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function BookingSection({ title, icon, bookings, empty, environment, paymentBusy, onRequestPayment }: { title: string; icon: React.ReactNode; bookings: CustomerBooking[]; empty: string; environment: PaymentEnvironment | null; paymentBusy: string | null; onRequestPayment: (booking: CustomerBooking) => Promise<void> }) {
  return (
    <section aria-label={title}>
      <div className="mb-4 flex items-center gap-3">{icon}<h2 className="font-heading text-2xl text-foreground">{title}</h2><Badge variant="outline">{bookings.length}</Badge></div>
      {bookings.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-sm leading-relaxed text-muted-foreground">{empty}</p> : (
        <ul className="space-y-4">{bookings.map((booking) => {
          const summary = booking.summary;
          const balance = summary?.balanceCents;
          const paymentBlock = customerPaymentBlockReason(booking);
          const ownCurrentPayment = booking.payment?.environment === environment ? booking.payment : null;
          return (
            <li key={booking.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="font-heading text-lg text-foreground">{booking.activity}</h3><p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4 shrink-0 text-primary" />{formatCustomerBookingDate(booking.date)}</p><p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><Users className="h-4 w-4 shrink-0 text-primary" />{booking.people ?? summary?.participants ?? "—"} plaza(s)</p></div>
                <Badge variant={booking.status === "confirmada" ? "default" : "outline"}>{CUSTOMER_BOOKING_STATUS[booking.status] ?? booking.status}</Badge>
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-border py-4 text-sm">
                <div><dt className="text-xs text-muted-foreground">Neto</dt><dd className="mt-1 font-semibold text-foreground">{summary?.totalCents === null || !summary ? "A confirmar" : formatPaymentAmount(summary.totalCents, summary.currency)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Pagado</dt><dd className="mt-1 font-semibold text-foreground">{summary ? formatPaymentAmount(summary.paidCents, summary.currency) : "—"}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Saldo</dt><dd className="mt-1 font-semibold text-primary">{!summary || balance === null || balance < 0 ? "En revisión" : formatPaymentAmount(balance, summary.currency)}</dd></div>
              </dl>
              {environment === "sandbox" && <p className="mt-3 text-xs text-muted-foreground">Importes del entorno de pruebas; no se mezclan con el entorno real.</p>}
              {paymentBlock && <p role="note" className="mt-3 text-sm text-muted-foreground">{CUSTOMER_PAYMENT_BLOCK_COPY[paymentBlock]}</p>}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                {ownCurrentPayment && !paymentBlock ? <Button asChild className="gap-2"><Link to={`/pago/${ownCurrentPayment.token}`}><CreditCard className="h-4 w-4" />Ir al pago · {formatPaymentAmount(ownCurrentPayment.amountCents, ownCurrentPayment.currency)}</Link></Button> : !paymentBlock && <Button variant="outline" disabled={!environment || paymentBusy !== null} onClick={() => void onRequestPayment(booking)}>{paymentBusy === booking.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}Solicitar enlace de pago</Button>}
                <Button asChild variant="ghost"><Link to="/calendario"><CheckCircle2 className="mr-2 h-4 w-4" />Consultar otra salida</Link></Button>
              </div>
              {!ownCurrentPayment && !paymentBlock && <p className="mt-2 text-xs text-muted-foreground">No hay un enlace vigente propio disponible. Solicitarlo no crea ningún cargo.</p>}
            </li>
          );
        })}</ul>
      )}
    </section>
  );
}
