import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckCircle2, Clock, MessageCircle, Phone, Search, Send } from "lucide-react";
import { contactChannels, telLink, whatsappLink } from "@/lib/crmContact";
import { saveFollowUp } from "@/components/admin/ContactTimeline";
import { postponeIso } from "@/lib/commercialAgenda";
import { useToast } from "@/hooks/use-toast";
import { createContactForSheet, type PendingProposal } from "@/lib/sheetContact";
import { agendaCounts, buildAgenda, formatAgendaDate, type AgendaBucket, type AgendaContact, type AgendaFilter } from "@/lib/commercialAgenda";

type Props<T extends AgendaContact> = {
  contacts: T[];
  stageLabels: Record<string, string>;
  onOpen: (id: string) => void;
  proposals?: PendingProposal[];
  onOpenSheet?: (id: string) => void;
  onProposalLinked?: () => void | Promise<void>;
  /** Recarga tras posponer o completar un seguimiento desde la lista. */
  onChanged?: () => void | Promise<void>;
};

const BUCKETS: { id: AgendaBucket; label: string }[] = [
  { id: "vencido", label: "Vencidos" },
  { id: "hoy", label: "Hoy" },
  { id: "proximo7", label: "Próximos 7 días" },
  { id: "sin_seguimiento", label: "Sin seguimiento" },
];
const BUCKET_LABEL: Record<AgendaBucket, string> = { ...Object.fromEntries(BUCKETS.map((b) => [b.id, b.label])), mas_adelante: "Más adelante" } as Record<AgendaBucket, string>;

/** Vista diaria de seguimiento comercial; solo lee los contactos ya cargados. */
export function CommercialAgenda<T extends AgendaContact>({ contacts, stageLabels, onOpen, proposals = [], onOpenSheet, onProposalLinked, onChanged }: Props<T>) {
  const { toast } = useToast();
  const [linking, setLinking] = useState<string | null>(null);
  const name = (id: string | null) => (id ? contacts.find((c) => c.id === id)?.nombre : undefined);
  const link = async (p: PendingProposal) => {
    setLinking(p.id);
    const r = await createContactForSheet(p.id, { title: p.title, customerName: p.customerName });
    setLinking(null);
    if (r.error) toast({ title: "No se pudo crear el contacto", description: r.error, variant: "destructive" });
    else toast({ title: "Contacto creado y vinculado" });
    await onProposalLinked?.();
  };
  const [busy, setBusy] = useState<string | null>(null);
  const follow = async (c: T, action: string | null, when: string | null, log: string, done: string) => {
    setBusy(c.id);
    const { error } = await saveFollowUp(c.id, action, when, log);
    setBusy(null);
    if (error) return toast({ title: "No se pudo guardar", description: error.message, variant: "destructive" });
    toast({ title: done });
    await onChanged?.();
  };
  const postpone = (c: T, days: number) => {
    const action = c.next_action?.trim() || "Volver a contactar";
    return follow(c, action, postponeIso(days), `Pospuesto ${days} días: ${action}`, `Pospuesto ${days} días`);
  };
  const [filter, setFilter] = useState<AgendaFilter>("todos");
  const [q, setQ] = useState("");
  const counts = useMemo(() => agendaCounts(contacts), [contacts]);
  const items = useMemo(() => buildAgenda(contacts, filter, q), [contacts, filter, q]);

  return (
    <section aria-label="Agenda comercial" className="space-y-5">

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {BUCKETS.map((b) => {
          const active = filter === b.id;
          const n = counts[b.id];
          return (
            <button key={b.id} type="button" aria-pressed={active} onClick={() => setFilter(active ? "todos" : b.id)}
              className={`rounded-lg border bg-card px-4 py-3 text-left transition-all duration-300 active:scale-95 ${active ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary"}`}>
              <span className="block text-xs uppercase tracking-wide text-muted-foreground">{b.label}</span>
              <span className={`font-heading text-2xl ${n && b.id === "vencido" ? "text-destructive" : n && b.id === "hoy" ? "text-primary" : "text-foreground"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div role="group" aria-label="Filtrar agenda" className="flex gap-2">
          <Button size="sm" variant={filter === "todos" ? "default" : "outline"} aria-pressed={filter === "todos"} onClick={() => setFilter("todos")}>Todos</Button>
          <Button size="sm" variant={filter === "mas_adelante" ? "default" : "outline"} aria-pressed={filter === "mas_adelante"} onClick={() => setFilter("mas_adelante")}>Más adelante · {counts.mas_adelante}</Button>
        </div>
        <label className="relative sm:ml-auto sm:w-72">
          <span className="sr-only">Buscar en la agenda</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, interés, email o teléfono" className="pl-9" />
        </label>
      </div>

      {proposals.length > 0 && (
        <div className="rounded-lg border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Send className="h-4 w-4 text-primary" aria-hidden />
            <h3 className="font-heading text-sm text-foreground">Propuestas enviadas sin confirmar</h3>
            <Badge variant="secondary">{proposals.length}</Badge>
          </div>
          <ul className="divide-y divide-border">
            {proposals.map((p) => {
              const who = name(p.contact_id) ?? (p.customerName || "Sin cliente");
              return (
                <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium text-foreground">{p.title}</p>
                      <Badge variant="outline">{p.view_count > 0 ? `Vista ${p.view_count}×` : "Sin abrir"}</Badge>
                      {!p.contact_id && <Badge variant="destructive">Sin contacto</Badge>}
                    </div>
                    <p className="truncate text-sm text-muted-foreground">{who}{p.sent_at ? ` · enviada ${formatAgendaDate(p.sent_at)}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {onOpenSheet && <Button size="sm" variant="outline" className="min-h-11" onClick={() => onOpenSheet(p.id)}>Ver propuesta</Button>}
                    {p.contact_id
                      ? <Button size="sm" className="min-h-11" onClick={() => onOpen(p.contact_id!)}>Abrir seguimiento</Button>
                      : <Button size="sm" className="min-h-11" disabled={linking === p.id} onClick={() => link(p)}>Crear contacto</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="font-heading text-foreground">{q ? "Ningún contacto coincide con la búsqueda" : "Nada pendiente en este filtro"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Prueba con otro filtro o búsqueda.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {items.map(({ contact: c, bucket }) => {
            const when = bucket === "sin_seguimiento" ? null : formatAgendaDate(c.next_action_at);
            return (
              <li key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-foreground">{c.nombre}</p>
                    <Badge variant={bucket === "vencido" ? "destructive" : bucket === "hoy" ? "default" : "outline"}>{BUCKET_LABEL[bucket]}</Badge>
                    {c.priority && <Badge variant={c.priority === "alta" ? "destructive" : "secondary"}>Prioridad {c.priority}</Badge>}
                    <Badge variant="outline">{stageLabels[c.pipeline_stage ?? "nuevo"] ?? "Nuevo"}</Badge>
                  </div>
                  {c.interes && <p className="truncate text-sm text-muted-foreground">{c.interes}</p>}
                  <p className="mt-1 text-sm text-foreground">
                    {bucket === "sin_seguimiento" || !c.next_action?.trim() ? <span className="text-muted-foreground">Sin próxima acción</span> : c.next_action}
                    {when && <span className="text-muted-foreground"> · {when}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {(() => {
                    const ch = contactChannels(c);
                    const wa = whatsappLink(ch.phone, `Hola ${c.nombre.split(" ")[0]}, soy Antonio de Naturaleza Sin Límites.`);
                    const tel = telLink(ch.phone);
                    return <>
                      {wa && <Button asChild size="icon" variant="outline" className="h-11 w-11"><a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp a ${c.nombre}`}><MessageCircle className="h-4 w-4" /></a></Button>}
                      {tel && <Button asChild size="icon" variant="outline" className="h-11 w-11"><a href={tel} aria-label={`Llamar a ${c.nombre}`}><Phone className="h-4 w-4" /></a></Button>}
                    </>;
                  })()}
                  <Button size="sm" variant="outline" className="min-h-11" disabled={busy === c.id} onClick={() => postpone(c, 2)}><Clock className="h-4 w-4" />+2 días</Button>
                  <Button size="sm" variant="outline" className="min-h-11" disabled={busy === c.id} onClick={() => postpone(c, 7)}>+1 semana</Button>
                  {bucket !== "sin_seguimiento" && c.next_action?.trim() && (
                    <Button size="sm" variant="outline" className="min-h-11" disabled={busy === c.id} onClick={() => follow(c, null, null, `Hecho: ${c.next_action}`, "Seguimiento completado")}><CheckCircle2 className="h-4 w-4" />Hecho</Button>
                  )}
                  <Button size="sm" className="min-h-11" onClick={() => onOpen(c.id)} aria-label={`Abrir seguimiento de ${c.nombre}`}>Abrir</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
