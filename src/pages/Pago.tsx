import { useCallback, useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { supabase } from "@/integrations/supabase/client";
import { getStripe } from "@/lib/stripe";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { AccountInvitation } from "@/components/customer/AccountInvitation";
import { Button } from "@/components/ui/button";
import { activityProfiles, getActivityCatalogImage } from "@/data/activityProfiles";
import { useCatalogForOuting } from "@/hooks/useCatalogForOuting";
import { OutingInstructionSections } from "@/components/shared/OutingInstructions";
import { useOutingPhotoState } from "@/hooks/useOutingPhoto";
import { resolveOutingImage } from "@/lib/outingImage";
import { LOGO_SRC } from "@/lib/site";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";

type Payment = {
  channel?: "stripe" | "bizum" | "efectivo";
  collectionFinal?: boolean;
  kind: "senal" | "manual";
  totalCents: number | null;
  paidCents?: number;
  balanceCents?: number | null;
  unitCents?: number | null;
  discountCents?: number | null;
  economicState?: "sin_pago" | "parcial" | "liquidada" | "revisar" | null;
  priceReliable?: boolean;
  reviewRequired?: boolean;
  environment: string;
  sessionState: "procesando" | "confirmando" | null;
  bookingState: "confirmada" | "fecha_pendiente" | "en_revision" | null;
  hasEvent: boolean;
  concept: string;
  amountCents: number;
  currency: string;
  status: string;
  paidAt: string | null;
  activity: string;
  date: string | null;
  people: string | null;
  rules?: string | null;
  steps?: string | null;
};

const WHATSAPP = "https://wa.me/34685609542?text=" +
  encodeURIComponent("Hola, tengo una duda sobre el pago de mi reserva.");

const formatAmount = (cents: number, currency: string) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);

const formatDate = (value: string | null) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const hasTime = value.includes("T");
  return d.toLocaleDateString("es-ES", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
    ...(hasTime ? { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" } : {}),
  });
};

const POLL_MS = 3000;
const POLL_LIMIT_MS = 45000;

const DESIGN_PAYMENT: Payment = {
  kind: "senal",
  totalCents: 18000,
  paidCents: 0,
  balanceCents: 18000,
  priceReliable: true,
  reviewRequired: false,
  environment: "sandbox",
  sessionState: null,
  bookingState: null,
  hasEvent: true,
  concept: "Señal de reserva",
  amountCents: 5400,
  currency: "eur",
  status: "pendiente",
  paidAt: null,
  activity: "Río Guadalmina",
  date: "2026-10-17",
  people: "2",
  rules: "Seguir en todo momento las indicaciones del guía\nPermanecer en el itinerario indicado y respetar el entorno",
  steps: "Recepción y ajuste del material\nAproximación y recorrido guiado\nRetorno al punto de encuentro",
};

const normalize = (value: string) => value.trim().toLocaleLowerCase("es-ES");

const getVerifiedActivityProfile = (activity?: string) => {
  if (!activity) return null;
  const target = normalize(activity);
  return (
    activityProfiles.find((profile) => normalize(profile.name) === target) ??
    activityProfiles.find((profile) => target.includes(normalize(profile.name)))
  );
};

export default function Pago() {
  const { token = "" } = useParams();
  const [searchParams] = useSearchParams();
  const isPreviewHost = window.location.hostname.endsWith(".lovable.app") || window.location.hostname === "localhost";
  const isDesignDemo = token === "demo" && (import.meta.env.DEV || isPreviewHost);
  const designState = searchParams.get("state");
  const justReturned = !!searchParams.get("session_id") || (isDesignDemo && designState === "processing");

  const demoPayment = designState === "paid"
    ? { ...DESIGN_PAYMENT, status: "pagado", bookingState: "confirmada" as const, paidCents: 5400, balanceCents: 12600 }
    : designState === "expired"
      ? { ...DESIGN_PAYMENT, status: "caducado" }
      : designState === "processing"
        ? { ...DESIGN_PAYMENT, sessionState: "confirmando" as const }
        : DESIGN_PAYMENT;

  const [payment, setPayment] = useState<Payment | null>(isDesignDemo ? demoPayment : null);
  const [loading, setLoading] = useState(!isDesignDemo);
  const [error, setError] = useState<"invalid" | "not_found" | "load" | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState(0);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pollExpired, setPollExpired] = useState(false);

  // La imagen de esta pantalla es la foto de la ficha del catálogo (subida desde
  // el panel); la imagen local del catálogo es solo el respaldo.
  const visualProfile = payment?.activity ? getVerifiedActivityProfile(payment.activity) : null;
  const { override: catalogOverride } = useCatalogForOuting(visualProfile?.category, visualProfile?.slug);
  const catalogPhoto = useOutingPhotoState(
    visualProfile?.category ?? "",
    visualProfile?.slug ?? "",
    catalogOverride?.imagePath,
  );
  const visualImage = resolveOutingImage({
    catalogImagePath: catalogOverride?.imagePath,
    photoUrl: catalogPhoto.url,
    settled: catalogPhoto.settled,
    localImage: visualProfile ? getActivityCatalogImage(visualProfile.category, visualProfile.slug) : null,
  });

  const loadStatus = useCallback(async () => {
    if (isDesignDemo) {
      setPayment(demoPayment);
      setLoading(false);
      return;
    }
    if (!/^[a-f0-9]{16,80}$/.test(token)) {
      setError("invalid");
      setLoading(false);
      return;
    }
    const { data, error: fnError } = await supabase.functions.invoke("get-payment", {
      body: { token, action: "status", checkSession: justReturned },
    });
    if (data?.payment) {
      setPayment(data.payment as Payment);
      setError(null);
    } else {
      const status = (fnError as { context?: { status?: number } } | null)?.context?.status;
      setError(status === 404 ? "not_found" : "load");
    }
    setLoading(false);
  }, [token, justReturned, isDesignDemo, designState]);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  // Webhook confirmation can take a few seconds: limited polling.
  const waiting = justReturned && payment?.status === "pendiente";
  useEffect(() => {
    if (!waiting) return;
    setPollExpired(false);
    const timer = setInterval(loadStatus, POLL_MS);
    const stop = setTimeout(() => { clearInterval(timer); setPollExpired(true); }, POLL_LIMIT_MS);
    return () => { clearInterval(timer); clearTimeout(stop); };
  }, [waiting, loadStatus]);

  const fetchClientSecret = useCallback(async (): Promise<string> => {
    const returnUrl = `${window.location.origin}/pago/${token}?session_id={CHECKOUT_SESSION_ID}`;
    const { data } = await supabase.functions.invoke("get-payment", {
      body: { token, action: "checkout", returnUrl },
    });
    if (data?.clientSecret) return data.clientSecret as string;
    if (data?.error === "already_paid") {
      await loadStatus();
      setCheckoutOpen(false);
      throw new Error("already_paid");
    }
    setCheckoutOpen(false);
    setCheckoutError(
      "No hemos podido abrir el pago. No se ha realizado ningún cargo: puedes reintentarlo; si ya habías iniciado un pago, se retomará el mismo.",
    );
    throw new Error("checkout_failed");
  }, [token, loadStatus]);

  const help = (
    <p className="text-center text-sm leading-6 text-muted-foreground">
      <Link to="/terminos" className="underline underline-offset-4 hover:text-primary">Términos y condiciones</Link>
      {" · "}
      <Link to="/privacidad" className="underline underline-offset-4 hover:text-primary">Privacidad</Link>
      {" · "}
      <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-primary">
        Ayuda por WhatsApp
      </a>
    </p>
  );

  const wrapper = (children: React.ReactNode) => (
    <main className="min-h-screen bg-background">
      <Helmet>
        <title>Completa tu reserva | Naturaleza Sin Límites</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <PaymentTestModeBanner />
      {payment?.status === "pagado" && payment.channel && <p className="px-4 pt-3 text-center text-sm text-foreground">Pago registrado · {{stripe: "Stripe", bizum: "Bizum", efectivo: "Efectivo"}[payment.channel]}</p>}
      <div className="mx-auto flex min-h-[calc(100vh-41px)] max-w-[1440px] flex-col px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <header className="mb-5 flex min-h-14 items-center justify-between gap-4 lg:mb-7">
          <Link to="/" aria-label="Naturaleza Sin Límites, inicio" className="inline-flex min-h-12 items-center rounded-md focus-visible:ring-offset-background">
            <img src={LOGO_SRC} alt="Naturaleza Sin Límites" className="h-16 w-auto object-contain sm:h-20" />
          </Link>
          <div className="flex flex-col items-end gap-2">
            {isDesignDemo && (
              <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                Vista de diseño · sin pago
              </span>
            )}
            {payment?.environment === "sandbox" && !isDesignDemo && (
              <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                Pago de prueba
              </span>
            )}
          </div>
        </header>
        <div className="grid flex-1 overflow-hidden rounded-lg border border-border bg-card shadow-card lg:grid-cols-[minmax(0,0.92fr)_minmax(480px,1.08fr)]">
          <PaymentVisual
            activity={payment?.activity}
            image={visualImage}
            categoryLabel={visualProfile?.categoryLabel}
          />
          <section className="flex min-w-0 flex-col justify-center px-5 py-6 sm:px-9 sm:py-8 lg:px-12 lg:py-12">
            <div className="mx-auto w-full max-w-xl space-y-5 sm:space-y-6">
              {children}
              {help}
            </div>
          </section>
        </div>
      </div>
    </main>
  );

  const card = (icon: React.ReactNode, title: string, body: React.ReactNode, actions?: React.ReactNode) =>
    wrapper(
      <div className="py-4 text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-primary/30 bg-primary/10">{icon}</div>
        <h1 className="mb-3 font-heading text-3xl font-extrabold leading-tight text-foreground sm:text-4xl">{title}</h1>
        <div className="mx-auto mb-7 max-w-md text-base leading-7 text-muted-foreground sm:text-lg">{body}</div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
      </div>,
    );

  const contactButtons = (
    <>
      <Button asChild><a href={WHATSAPP} target="_blank" rel="noopener noreferrer">Escríbenos por WhatsApp</a></Button>
      <Button asChild variant="outline"><Link to="/contacto">Contacto</Link></Button>
    </>
  );

  if (loading) {
    return wrapper(
      <div className="flex flex-col items-center justify-center gap-5 py-20 text-center" aria-live="polite">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <h1 className="font-heading text-3xl font-extrabold text-foreground sm:text-4xl">Preparando tu pago</h1>
        <p className="text-base text-muted-foreground">Estamos cargando los datos de tu reserva.</p>
      </div>,
    );
  }

  const warn = <AlertTriangle className="h-8 w-8 text-primary" />;

  if (error === "invalid" || error === "not_found" || (!payment && error !== "load")) {
    return card(warn, "Enlace no válido",
      "Este enlace de pago no existe o está incompleto. Revisa que lo hayas copiado entero.", contactButtons);
  }
  if (error === "load" || !payment) {
    return card(warn, "No hemos podido cargar el pago",
      "Puede ser un problema temporal de conexión. No se ha realizado ningún cargo.",
      <>
        <Button onClick={() => { setLoading(true); loadStatus(); }}>
          <RefreshCw className="mr-2 h-4 w-4" /> Reintentar
        </Button>
        {contactButtons}
      </>);
  }

  const amount = formatAmount(payment.amountCents, payment.currency);
  const isDeposit = payment.kind === "senal";

  // ---- Paid: payment state and booking state shown separately ----
  if (payment.status === "pagado") {
    const ok = <CheckCircle2 className="h-10 w-10 text-primary" />;
    const paid = payment.paidCents ?? payment.amountCents;
    const confirmed = payment.bookingState === "confirmada";
    const reliableTotal = payment.priceReliable !== false && payment.totalCents !== null;
    const balance = payment.balanceCents ?? (reliableTotal ? payment.totalCents! - paid : null);
    return wrapper(<div className="space-y-5">
      <div className="flex items-center gap-3">{ok}<h1 className="font-heading text-3xl font-bold text-foreground">{confirmed ? "Tu actividad está confirmada" : "Pago recibido"}</h1></div>
      <p className="font-heading text-xl text-foreground">{payment.activity}</p>
      {formatDate(payment.date) && <p className="text-muted-foreground">{confirmed ? "Fecha confirmada" : "Fecha"}: {formatDate(payment.date)}</p>}
      {payment.people && <p className="text-muted-foreground">{payment.people} participante(s)</p>}
      {payment.bookingState === "en_revision" && <p className="text-muted-foreground">Estamos comprobando la disponibilidad de plazas y te contactaremos. No necesitas volver a pagar.</p>}
      <dl className="space-y-3 border-y border-border py-5 text-foreground">
        {payment.unitCents != null && payment.people && <div className="flex justify-between gap-4"><dt>{payment.people} × {formatAmount(payment.unitCents, payment.currency)} por persona</dt><dd>{formatAmount(payment.unitCents * Number(payment.people), payment.currency)}</dd></div>}
        {!!payment.discountCents && <div className="flex justify-between gap-4"><dt>Descuento</dt><dd>− {formatAmount(payment.discountCents, payment.currency)}</dd></div>}
        <div className="flex justify-between gap-4 font-bold"><dt>Total neto</dt><dd>{reliableTotal ? formatAmount(payment.totalCents!, payment.currency) : "Precio a confirmar"}</dd></div>
        <div className="flex justify-between gap-4"><dt>Pagado acumulado</dt><dd>{formatAmount(paid, payment.currency)}</dd></div>
        <div className="flex justify-between gap-4 font-bold text-primary"><dt>Saldo pendiente</dt><dd>{balance !== null && balance >= 0 ? formatAmount(balance, payment.currency) : reliableTotal ? "En revisión" : "Precio a confirmar"}</dd></div>
      </dl>
      {payment.reviewRequired && <p className="rounded-lg border border-primary/40 bg-primary/10 p-4 text-sm text-foreground">Estamos revisando los importes de tu reserva. No necesitas realizar otro pago; te contactaremos si hace falta.</p>}
      {confirmed && <><p className="text-foreground">¡Felicidades por contratar Naturaleza Sin Límites! Tu próxima aventura ya tiene fecha.</p><div className="rounded-lg border border-primary/50 bg-primary/10 p-4"><p className="font-heading text-sm font-bold uppercase tracking-wide text-primary">Pasos a seguir</p><p className="mt-1 text-sm text-foreground">Te enviaremos por email o WhatsApp tu dossier: horario, qué necesitas, normas y el registro para el seguro.</p></div></>}
      <AccountInvitation compact />
      <Button asChild variant="outline" className="w-full"><Link to="/newsletter">Suscribirme a la newsletter</Link></Button>
      <p className="text-sm text-muted-foreground">Suscripción opcional, con consentimiento separado y confirmación por correo.</p>
    </div>);
  }

  if (payment.status !== "pendiente") {
    if (payment.status === "en_validacion") {
      return card(
        warn,
        "Pendiente de confirmar disponibilidad",
        "Esta solicitud no está asociada a una salida programada. Antonio revisará la disponibilidad y, si se confirma, te enviará un nuevo enlace de pago. No hagas ningún pago por ahora.",
        contactButtons,
      );
    }
    if (payment.status === "plaza_liberada") {
      return card(
        warn,
        "El bloqueo de tu plaza ha caducado",
        "Este enlace ya no admite nuevos pagos. Si estabas pagando o acabas de pagar, el cargo puede tardar unos minutos en registrarse: no repitas el pago y escríbenos para revisarlo. Si no llegaste a pagar, vuelve a reservar desde la ficha de la actividad (si aún quedan plazas).",
        contactButtons,
      );
    }
    const title = payment.status === "caducado" ? "Enlace caducado"
      : payment.status === "cancelado" ? "Cobro cancelado" : "Cobro no disponible";
    return card(warn, title, "Este enlace ya no admite pagos. Escríbenos y te ayudamos.", contactButtons);
  }

  // ---- Returned from checkout but not confirmed yet ----
  if (justReturned && payment.sessionState) {
    const processing = payment.sessionState === "procesando";
    return card(
      pollExpired ? <Clock className="h-8 w-8 text-primary" /> : <Loader2 className="h-8 w-8 animate-spin text-primary" />,
      processing ? "Pago en procesamiento" : "Confirmando tu pago",
      processing
        ? "Tu método de pago tarda en completarse. Actualizaremos el estado cuando se confirme; no vuelvas a pagar."
        : pollExpired
          ? "Aún no tenemos la confirmación. No vuelvas a pagar: actualiza en unos minutos o contáctanos."
          : "Estamos verificando el pago. Esto suele tardar unos segundos.",
      (pollExpired || processing) && (
        <>
          <Button onClick={loadStatus}><RefreshCw className="mr-2 h-4 w-4" /> Actualizar estado</Button>
          {contactButtons}
        </>
      ),
    );
  }

  const date = formatDate(payment.date);
  const matchedProfile = getVerifiedActivityProfile(payment.activity);
  const payLabel = isDeposit ? `Pagar señal de ${amount}` : `Pagar ${amount}`;
  const reliableTotal = payment.priceReliable !== false && payment.totalCents !== null;
  const paidCents = payment.paidCents ?? 0;
  const currentBalance = payment.balanceCents ?? (reliableTotal ? payment.totalCents! - paidCents : null);
  const balanceAfterPayment = currentBalance !== null && currentBalance >= payment.amountCents
    ? currentBalance - payment.amountCents
    : null;

  return wrapper(
    <>
      <div>
        <p className="mb-2 text-sm font-semibold uppercase text-primary">Pago de reserva</p>
        <h1 className="font-heading text-4xl font-extrabold leading-[1.08] text-foreground sm:text-5xl lg:text-[3.25rem]">Completa tu reserva</h1>
        <p className="mt-4 font-heading text-xl font-bold leading-snug text-foreground sm:mt-5">{payment.activity}</p>

        <div className="mt-4 grid gap-3 text-base text-muted-foreground sm:grid-cols-2">
          {date && (
            <span className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 shrink-0 text-primary" />
              {payment.hasEvent ? date : `Fecha solicitada: ${date}`}
            </span>
          )}
          {payment.people && (
            <span className="flex items-center gap-2">
              <Users className="h-5 w-5 shrink-0 text-primary" /> {payment.people} participante(s)
            </span>
          )}
        </div>

        <dl className="mt-5 space-y-2.5 border-y border-border py-4 text-sm sm:mt-7 sm:space-y-3 sm:py-6">
          <div>
            <dt className="text-sm font-semibold uppercase text-muted-foreground">Pagas ahora</dt>
            <dd className="mt-1 font-heading text-[2.75rem] font-extrabold leading-none text-primary sm:text-5xl">{amount}</dd>
          </div>
          {isDeposit && payment.totalCents !== null && (
            <div className="flex justify-between gap-4 pt-2 text-muted-foreground">
              <dt>Señal — 30 % del total</dt><dd className="font-semibold text-foreground">{amount}</dd>
            </div>
          )}
          {reliableTotal ? (
            <>
              <div className="flex justify-between gap-4 text-muted-foreground">
                <dt>Total neto</dt><dd>{formatAmount(payment.totalCents!, payment.currency)}</dd>
              </div>
              <div className="flex justify-between gap-4 text-muted-foreground">
                <dt>Pagado acumulado</dt><dd>{formatAmount(paidCents, payment.currency)}</dd>
              </div>
            </>
          ) : (
            <div className="flex justify-between gap-4 text-muted-foreground"><dt>Total de la actividad</dt><dd>Precio a confirmar</dd></div>
          )}
          {balanceAfterPayment !== null && (
            <div className="flex justify-between gap-4 text-muted-foreground">
              <dt>Saldo después de este pago</dt>
              <dd>{formatAmount(balanceAfterPayment, payment.currency)}</dd>
            </div>
          )}
        </dl>
        {!payment.hasEvent && payment.kind === "senal" && (
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            La fecha solicitada queda pendiente de confirmación por nuestra parte.
          </p>
        )}
      </div>

      {checkoutError && (
        <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-sm leading-6 text-foreground">
          {checkoutError}
        </div>
      )}

      {!checkoutOpen ? (
        <div>
          {/* La llamada a la acción y los mensajes van dentro del botón. */}
          <Button
            className="w-full py-4 text-base normal-case sm:py-5 sm:text-lg"
            size="lg"
            disabled={isDesignDemo}
            onClick={() => { setCheckoutError(null); setCheckoutKey((k) => k + 1); setCheckoutOpen(true); }}
          >
            <span className="flex w-full flex-col items-center gap-1.5">
              <span className="font-heading text-lg font-extrabold uppercase tracking-wider sm:text-xl">
                {isDesignDemo ? `${payLabel} · deshabilitado` : checkoutError ? `Reintentar · ${payLabel}` : payLabel}
              </span>
              <span className="mt-0.5 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full bg-background/85 px-3 py-1 text-[11px] font-semibold normal-case tracking-normal text-primary-foreground sm:text-xs">
                <span>Tu próxima aventura empieza aquí</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck />
                  Pago seguro con Stripe
                </span>
              </span>
            </span>
          </Button>
        </div>
      ) : (
        <div id="checkout" className="overflow-hidden rounded-md border border-border bg-card p-2">
          <EmbeddedCheckoutProvider key={checkoutKey} stripe={getStripe()} options={{ fetchClientSecret }}>
            <EmbeddedCheckout />
          </EmbeddedCheckoutProvider>
        </div>
      )}

      {/* Normas y pasos de la salida, plegables para no sobrecargar la pasarela. */}
      <OutingInstructionSections rules={payment.rules} steps={payment.steps} />
    </>,
  );
}

function PaymentVisual({ activity, image, categoryLabel }: { activity?: string; image: string | null; categoryLabel?: string }) {
  return (
    <aside className="relative min-h-56 overflow-hidden bg-secondary sm:min-h-80 lg:min-h-[680px]">
      {image ? (
        <img src={image} alt="" className="nsl-visual-drift absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-secondary via-card to-background" />
      )}
      {/* El plano/foto se muestra despejado: el titular y los mensajes van en el botón. */}
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-background/70 to-transparent" />
      <div className="relative flex h-full min-h-56 flex-col justify-between p-5 sm:min-h-80 sm:p-8 lg:min-h-[680px] lg:p-10">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary sm:tracking-[0.3em] sm:text-xs">
              Naturaleza Sin Límites
            </p>
            <div className="mt-1.5 h-0.5 w-12 bg-primary" />
          </div>
          {categoryLabel && (
            <span className="shrink-0 rounded-full border border-foreground/15 bg-background/40 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-foreground backdrop-blur-sm">
              {categoryLabel}
            </span>
          )}
        </div>
        {activity && (
          <div className="mt-auto flex w-full items-center justify-center rounded-2xl border border-foreground/10 bg-background/45 px-5 py-4 backdrop-blur-md">
            <span className="text-center font-heading text-xl font-bold leading-tight text-foreground sm:text-2xl">{activity}</span>
          </div>
        )}
      </div>
    </aside>
  );
}
