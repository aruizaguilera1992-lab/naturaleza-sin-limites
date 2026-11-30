import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Copy, Loader2, Mail, MessageCircle, Phone, Save, CheckCircle2 } from "lucide-react";
import { contactChannels, isValidEmail, normalizePhone, mailtoLink, telLink, whatsappLink } from "@/lib/crmContact";
import { ContactSuggestions } from "@/components/admin/ContactSuggestions";
import { ConfirmedCustomerData } from "@/components/admin/contact/ConfirmedCustomerData";

export type CrmContact = {
  id: string;
  nombre: string;
  contacto: string;
  interes: string;
  email?: string | null;
  phone?: string | null;
  client_type?: string | null;
  goal?: string | null;
  experience_level?: string | null;
  participants?: number | null;
  /** Personas indicadas en el formulario original (solo lectura, valor inicial). */
  personas?: number | null;
  desired_dates?: string | null;
  contact_preference?: string | null;
  priority?: string | null;
  pipeline_stage?: string | null;
  recommended_service?: string | null;
  tags?: string[] | null;
  activities_interest?: string[] | null;
};

const OPT = {
  pipeline_stage: [["nuevo", "Nuevo"], ["contactado", "Contactado"], ["propuesta", "Propuesta enviada"], ["negociacion", "En negociación"], ["ganado", "Ganado"], ["perdido", "Perdido"]],
  priority: [["alta", "Alta"], ["media", "Media"], ["baja", "Baja"]],
  client_type: [["particular", "Particular"], ["grupo", "Grupo"], ["empresa", "Empresa"], ["centro_educativo", "Centro educativo"]],
  experience_level: [["ninguna", "Sin experiencia"], ["iniciacion", "Iniciación"], ["intermedio", "Intermedio"], ["avanzado", "Avanzado"]],
  contact_preference: [["whatsapp", "WhatsApp"], ["llamada", "Llamada"], ["email", "Email"]],
} as const;

const CHANNEL_LABEL: Record<string, string> = { whatsapp: "WhatsApp", llamada: "Llamada", email: "Email", otro: "Otro" };
const NONE = "__none";

export const CHANNEL_LABELS = CHANNEL_LABEL;

/** Inserta un evento de comunicación (misma escritura que antes). */
export function useRegisterCommunication(contactId: string, onSaved: () => void) {
  const { toast } = useToast();
  const [logging, setLogging] = useState(false);
  const register = async (channel: string, body: string) => {
    setLogging(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("contact_events").insert({
      contact_id: contactId,
      kind: `comunicacion_${channel}`,
      body: body.trim() || null,
      origin: "manual",
      author_id: u.user?.id ?? null,
    });
    setLogging(false);
    if (error) { toast({ title: "No se pudo registrar", description: error.message, variant: "destructive" }); return false; }
    toast({ title: "Comunicación registrada", description: CHANNEL_LABEL[channel] });
    onSaved();
    return true;
  };
  return { register, logging };
}

export function defaultProposalMessage(contact: CrmContact) {
  const firstName = contact.nombre.split(" ")[0] || "";
  return `Hola ${firstName}, soy Antonio de Naturaleza Sin Límites. Te escribo por tu interés en ${contact.interes || "nuestras actividades"}.`;
}

/** Registro manual de comunicaciones (pestaña Seguimiento). */
export function ContactCommunicationLog({ contactId, onSaved }: { contactId: string; onSaved: () => void }) {
  const [logChannel, setLogChannel] = useState("whatsapp");
  const [logBody, setLogBody] = useState("");
  const { register, logging } = useRegisterCommunication(contactId, onSaved);
  return (
    <section aria-labelledby="crm-log" className="border-t border-border pt-5">
      <h3 id="crm-log" className="font-heading text-sm font-semibold uppercase tracking-wide text-foreground">Registrar comunicación</h3>
      <div className="mt-3 grid gap-2 sm:grid-cols-[140px_1fr_auto]">
        <Select value={logChannel} onValueChange={setLogChannel}>
          <SelectTrigger aria-label="Canal"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(CHANNEL_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <Input aria-label="Resumen" placeholder="Qué habéis hablado" value={logBody} onChange={(e) => setLogBody(e.target.value)} maxLength={1000} />
        <Button disabled={logging || !logBody.trim()} onClick={async () => { if (await register(logChannel, logBody)) setLogBody(""); }}>
          {logging ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}Registrar
        </Button>
      </div>
    </section>
  );
}

/** Contenido de «Preparar propuesta»: sugerencias del catálogo + mensaje + envío. */
export function ProposalPanel({ contact, message, setMessage, onSaved }: {
  contact: CrmContact; message: string; setMessage: (m: string) => void; onSaved: () => void;
}) {
  const { toast } = useToast();
  const [pending, setPending] = useState<string | null>(null);
  const { register, logging } = useRegisterCommunication(contact.id, onSaved);
  const firstName = contact.nombre.split(" ")[0] || "";
  const { email, phone } = contactChannels(contact);
  const wa = whatsappLink(phone, message);
  const tel = telLink(phone);
  const mail = mailtoLink(email, "Naturaleza Sin Límites", message);
  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); toast({ title: `${label} copiado` }); }
    catch { toast({ title: "No se pudo copiar", variant: "destructive" }); }
  };
  const action = (href: string | null, channel: string, label: string, Icon: typeof Mail) => (
    <Button asChild={!!href} variant="outline" size="sm" disabled={!href} title={href ? undefined : "Dato no válido"}>
      {href ? (
        <a href={href} target={channel === "llamada" ? undefined : "_blank"} rel="noopener noreferrer" onClick={() => setPending(channel)}>
          <Icon className="mr-1 h-4 w-4" />{label}
        </a>
      ) : (<span><Icon className="mr-1 h-4 w-4" />{label}</span>)}
    </Button>
  );
  return (
    <div className="space-y-5">
      <ContactSuggestions
        firstName={firstName}
        interests={contact.activities_interest}
        interes={contact.interes}
        experience={contact.experience_level}
        onUseMessage={setMessage}
      />
      <section aria-labelledby="crm-actions" className="border-t border-border pt-4">
        <Label htmlFor="crm-msg" className="block text-xs text-muted-foreground">Mensaje (puedes editarlo antes de abrir la app)</Label>
        <Textarea id="crm-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="mt-1" />
        <h3 id="crm-actions" className="sr-only">Enviar propuesta</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {action(wa, "whatsapp", "WhatsApp", MessageCircle)}
          {action(tel, "llamada", "Llamar", Phone)}
          {action(mail, "email", "Email", Mail)}
          <Button variant="ghost" size="sm" onClick={() => copy(message, "Mensaje")}><Copy className="mr-1 h-4 w-4" />Copiar mensaje</Button>
        </div>
        {!phone && !email && <p className="mt-2 text-xs text-muted-foreground">No hay teléfono ni email válidos para este contacto.</p>}
        {pending && (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm text-foreground">
            <span>¿Has enviado el mensaje por {CHANNEL_LABEL[pending]}?</span>
            <Button size="sm" disabled={logging} onClick={async () => { if (await register(pending, pending === "llamada" ? "Llamada realizada" : message)) setPending(null); }}>
              <CheckCircle2 className="mr-1 h-4 w-4" />Sí, registrar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>No</Button>
          </div>
        )}
      </section>
    </div>
  );
}

/** Compatibilidad: clasificación + registro manual juntos. */
export function ContactCrmPanel({ contact, onSaved }: { contact: CrmContact; onSaved: () => void }) {
  return (
    <div className="space-y-6">
      <ContactClassificationForm contact={contact} onSaved={onSaved} />
      <ContactCommunicationLog contactId={contact.id} onSaved={onSaved} />
    </div>
  );
}

/** Clasificación comercial (pestaña Ficha). Nunca escribe `status`. */
export function ContactClassificationForm({ contact, onSaved }: { contact: CrmContact; onSaved: () => void }) {
  const { toast } = useToast();
  // No se resincroniza desde props: el padre remonta con key por contacto.
  const [form, setForm] = useState(() => toForm(contact));
  const [saving, setSaving] = useState(false);
  const set = (k: keyof ReturnType<typeof toForm>, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const nombre = form.nombre.trim(), email = form.email.trim(), phone = form.phone.trim();
    if (nombre.length < 2 || (!email && !phone) || (email && !isValidEmail(email)) || (phone && !normalizePhone(phone))) {
      toast({ title: "Revisa los datos personales", description: "Indica el nombre y al menos un email o teléfono válido.", variant: "destructive" });
      return;
    }
    const participants = form.participants.trim() ? Number(form.participants) : null;
    if (participants !== null && (!Number.isInteger(participants) || participants < 1 || participants > 500)) {
      toast({ title: "Participantes no válido", description: "Escribe un número entero.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("contact_submissions").update({
      nombre,
      email: email || null,
      phone: phone || null,
      contacto: email || phone,
      pipeline_stage: form.pipeline_stage || "nuevo",
      priority: form.priority || null,
      client_type: form.client_type || null,
      experience_level: form.experience_level || null,
      contact_preference: form.contact_preference || null,
      goal: form.goal.trim() || null,
      desired_dates: form.desired_dates.trim() || null,
      recommended_service: form.recommended_service.trim() || null,
      participants,
      tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
    }).eq("id", contact.id);
    setSaving(false);
    if (error) return toast({ title: "No se pudo guardar", description: error.message, variant: "destructive" });
    toast({ title: "Datos del cliente guardados" });
    onSaved();
  };

  return (
    <section aria-labelledby="crm-personal" className="space-y-5">
      <div>
        <h3 id="crm-personal" className="font-heading text-sm font-semibold uppercase tracking-wide text-foreground">Datos personales</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">{txt("Nombre y apellidos", "nombre")}</div>
          {txt("Email", "email", "email")}
          {txt("Teléfono", "phone", "tel")}
        </div>
        <ConfirmedCustomerData contact={contact} onUse={(fields) => setForm((current) => ({ ...current, ...fields }))} />
      </div>
      <div className="border-t border-border pt-5">
      <h3 id="crm-class" className="font-heading text-sm font-semibold uppercase tracking-wide text-foreground">Datos para preparar la actividad</h3>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {sel("Etapa comercial", "pipeline_stage", false)}
        {sel("Prioridad", "priority")}
        {txt("Personas", "participants", "number")}
        {txt("Fechas deseadas", "desired_dates")}
        {sel("Experiencia", "experience_level")}
        {sel("Tipo de cliente", "client_type")}
        {sel("Prefiere", "contact_preference")}
      </div>
      </div>
      <Button className="mt-3" size="sm" onClick={save} disabled={saving}>
        {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}Guardar datos
      </Button>
    </section>
  );

  function sel(label: string, key: keyof typeof OPT, allowEmpty = true) {
    const id = `crm-${key}`;
    return (
      <div>
        <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
        <Select value={form[key] || NONE} onValueChange={(v) => set(key, v === NONE ? "" : v)}>
          <SelectTrigger id={id} className="mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            {allowEmpty && <SelectItem value={NONE}>Sin indicar</SelectItem>}
            {OPT[key].map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    );
  }
  function txt(label: string, key: keyof ReturnType<typeof toForm>, type = "text") {
    const id = `crm-${key}`;
    return (
      <div>
        <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
        <Input id={id} type={type} className="mt-1" value={form[key]} onChange={(e) => set(key, e.target.value)} maxLength={key === 'nombre' ? 120 : key === 'email' ? 150 : key === 'phone' ? 30 : 300} />
      </div>
    );
  }
}

function toForm(c: CrmContact) {
  const channels = contactChannels(c);
  return {
    nombre: c.nombre,
    email: c.email?.trim() || channels.email || "",
    phone: c.phone?.trim() || channels.phone || "",
    pipeline_stage: c.pipeline_stage ?? "nuevo",
    priority: c.priority ?? "",
    client_type: c.client_type ?? "",
    experience_level: c.experience_level ?? "",
    contact_preference: c.contact_preference ?? "",
    goal: c.goal ?? "",
    desired_dates: c.desired_dates ?? "",
    recommended_service: c.recommended_service ?? "",
    participants: c.participants != null ? String(c.participants) : c.personas != null ? String(c.personas) : "",
    tags: (c.tags ?? []).join(", "),
  };
}
