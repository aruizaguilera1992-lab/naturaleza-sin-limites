import { useEffect, useState } from 'react';
import { Plus, Mail, MessageCircle, Save, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { canPrepareDossier } from '@/lib/dossierEligibility';
import { defaultDossier, dossierDiscipline, dossierExtras, normalizeDossierForm, lines, safeWhatsappGroup, syncDossier, EXTRA_OPTIONS, type DossierSource, type DossierProfile, whatsappDossierText, type DossierContent, type DossierParticipant } from '@/lib/activityDossier';

interface Props { booking: { id: string; activity: string; name?: string | null; email?: string | null; phone?: string | null; contact: string; status: string; paid_amount_cents?: number | null; event_id?: string | null }; defaultRules?: string | null; verifiedSeatState?: string | null; globalEvent?: boolean }
type Row = { id: string; token: string; status: string; content: DossierContent; participants: DossierParticipant[]; sent_at: string | null; completed_at: string | null };

export function DossierPanel({ booking, defaultRules, verifiedSeatState, globalEvent = false }: Props) {
  const [row, setRow] = useState<Row | null>(null);
  const [c, setC] = useState<DossierContent>(() => defaultDossier(booking.activity, defaultRules));
  const [needs, setNeeds] = useState(c.needs.join('\n'));
  const [rules, setRules] = useState(c.rules.join('\n'));
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [src, setSrc] = useState<DossierSource | null>(null);
  const [extraText, setExtraText] = useState((c.extras ?? []).filter((x) => !EXTRA_OPTIONS.includes(x)).join('\n'));
  const apply = (next: DossierContent) => { setC(next); setNeeds(next.needs.join('\n')); setRules(next.rules.join('\n')); setExtraText((next.extras ?? []).filter((x) => !EXTRA_OPTIONS.includes(x)).join('\n')); };
  const [seatState, setSeatState] = useState(verifiedSeatState);
  const paid = globalEvent || canPrepareDossier(booking, seatState);
  const table = globalEvent ? 'event_dossiers' : 'activity_dossiers';
  const discipline = dossierDiscipline(src?.discipline || c.discipline, booking.activity, c);
  const ferrata = discipline === 'ferratas';
  const canyoning = discipline === 'barranquismo';
  const equipmentOnly = discipline === 'espeleologia' || discipline === 'escalada';
  const measurements = ferrata || canyoning || equipmentOnly;
  const extraOptions = dossierExtras(discipline);
  const formLabel = { ferratas: 'Vía ferrata · medidas de casco y arnés + autorización de menores', barranquismo: 'Barranquismo · medidas de neopreno, escarpines, casco y arnés + autorización de menores', espeleologia: 'Espeleología · cabeza y cintura para casco y arnés + autorización de menores', escalada: 'Escalada · cabeza y cintura para casco y arnés + autorización de menores', general: 'Actividad · datos del seguro y necesidades de material' }[discipline];
  const downloadAuthorization = async (p: DossierParticipant) => {
    if (!row || !p.authorization) return;
    const { data, error } = await supabase.functions.invoke('dossier-authorization', { body: { dossierId: row.id, path: p.authorization.path } });
    if (error || !data?.url) { toast.error('No se pudo abrir la autorización'); return; }
    window.open(data.url, '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      if (!globalEvent && booking.event_id && verifiedSeatState === undefined) {
        const { data: seats } = await supabase.from('activity_event_bookings').select('state').eq('booking_id', booking.id).eq('event_id', booking.event_id).maybeSingle();
        if (!alive) return;
        setSeatState(seats?.state ?? null);
      }
      const [{ data }, ev, sh] = await Promise.all([
        supabase.from(table as 'activity_dossiers').select('id, token, status, content, participants, sent_at, completed_at').eq((globalEvent ? 'event_id' : 'booking_id') as 'booking_id', globalEvent ? booking.event_id! : booking.id),
        booking.event_id ? supabase.from('activity_events').select('category, title, starts_at, meeting_point_public, meeting_point_private, rules, steps, whatsapp_group_url, catalog_snapshot').eq('id', booking.event_id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from('activity_sheets').select('content').eq('booking_id', booking.id).limit(1),
      ]);
      if (!alive) return;
      const e = ev.data as { category?: string; title?: string; starts_at?: string; meeting_point_public?: string | null; meeting_point_private?: string | null; rules?: string | null; steps?: string | null; catalog_snapshot?: Record<string, unknown> | null } | null;
      const sc = ((Array.isArray(sh.data) ? sh.data[0] : null)?.content ?? null) as Record<string, unknown> | null;
      const cat = (e?.catalog_snapshot ?? {}) as Record<string, unknown>;
      const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : null);
      const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
      const source: DossierSource | null = e
        ? { discipline: e.category, title: e.title, startsAt: e.starts_at, meetingPoint: e.meeting_point_private || e.meeting_point_public, steps: e.steps || str(cat.steps), rules: e.rules || str(cat.rules) || defaultRules, bring: arr(cat.bring), includes: arr(cat.includes), duration: str(cat.duration), whatsappGroup: str((e as { whatsapp_group_url?: string | null }).whatsapp_group_url) }
        : sc ? { discipline: str(sc.discipline), title: str(sc.title), meetingPoint: str(sc.meetingPoint), steps: str(sc.steps), rules: str(sc.rules) || defaultRules, bring: arr(sc.bring), includes: arr(sc.includes), duration: str(sc.duration), whatsappGroup: str(sc.whatsappGroup), profile: sheetProfile(sc) }
        : null;
      if (source && e && sc) source.profile = sheetProfile(sc);
      setSrc(source);
      const r = (Array.isArray(data) ? data[0] : data) as unknown as Row | undefined;
      if (r?.content) { setRow(r); apply(normalizeDossierForm({ ...r.content, profile: r.content.profile ?? source?.profile ?? undefined }, dossierDiscipline(source?.discipline || r.content.discipline, booking.activity, r.content))); } else if (source) apply(syncDossier(defaultDossier(booking.activity, defaultRules), source));
      setLoading(false);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking.id]);

  const toggleExtra = (x: string, on: boolean) => setC({ ...c, extras: on ? [...(c.extras ?? []), x] : (c.extras ?? []).filter((y) => y !== x) });
  const content = (): DossierContent => normalizeDossierForm({ ...c, whatsappGroup: safeWhatsappGroup(c.whatsappGroup) ?? '', needs: lines(needs), rules: lines(rules), schedule: c.schedule.filter((s) => s.label.trim()), extras: [...(c.extras ?? []).filter((x) => extraOptions.includes(x)), ...lines(extraText)] }, discipline);
  const save = async (): Promise<Row | null> => {
    if (!paid || loading) return null;
    setBusy(true);
    const payload = globalEvent ? { event_id: booking.event_id!, content: content() as never } : { booking_id: booking.id, content: content() as never };
    const q = row ? supabase.from(table as 'activity_dossiers').update(payload as never).eq('id', row.id) : supabase.from(table as 'activity_dossiers').insert(payload as never);
    const { data, error } = await q.select('id, token, status, content, participants, sent_at, completed_at').single();
    setBusy(false);
    if (error) { toast.error('No se pudo guardar el dossier'); return null; }
    const r = data as unknown as Row; setRow(r); toast.success('Dossier guardado'); return r;
  };
  const link = (r: Row) => `${window.location.origin}/dossier/${r.token}`;
  const sendEmail = async () => {
    const email = booking.email || (booking.contact.includes('@') ? booking.contact : '');
    if (!email) { toast.error('La reserva no tiene email'); return; }
    const r = await save(); if (!r) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('send-activity-dossier', { body: { id: r.id, email, origin: window.location.origin, send_id: crypto.randomUUID() } });
    setBusy(false);
    if (error || !(data as { ok?: boolean })?.ok) { toast.error('No se pudo enviar el correo'); return; }
    setRow({ ...r, status: r.status === 'completado' ? r.status : 'enviado', sent_at: new Date().toISOString() }); toast.success(`Dossier enviado a ${email}`);
  };
  const publicLink = async () => {
    const r = await save(); if (!r) return null;
    const { error } = await supabase.from(table as 'activity_dossiers').update({ status: 'enviado', sent_at: new Date().toISOString() }).eq('id', r.id);
    if (error) { toast.error('No se pudo activar el enlace'); return null; }
    setRow({ ...r, status: 'enviado' }); return link(r);
  };
  const sendWhatsapp = async () => {
    if (globalEvent) { const url = await publicLink(); if (url) window.open(`https://wa.me/?text=${encodeURIComponent(whatsappDossierText(null, booking.activity, url))}`, '_blank', 'noopener,noreferrer'); return; }
    const r = await save(); if (!r) return;
    if (r.status === 'borrador') { await supabase.from(table as 'activity_dossiers').update({ status: 'enviado', sent_at: new Date().toISOString() }).eq('id', r.id); setRow({ ...r, status: 'enviado' }); }
    const phone = (booking.phone ?? '').replace(/\D/g, '');
    const to = phone.length === 9 ? `34${phone}` : phone;
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(whatsappDossierText(booking.name ?? null, booking.activity, link(r)))}`, '_blank', 'noopener,noreferrer');
  };
  const statusLabel = row?.status === 'completado' ? 'Completado por el cliente' : row?.status === 'enviado' ? 'Enviado' : row ? 'Borrador' : 'Sin crear';

  return (
    <section aria-labelledby="dossier-title" className="mt-4 rounded-xl border border-border bg-background/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id="dossier-title" className="font-heading font-semibold text-foreground">{globalEvent ? "Dossier global de la salida" : "Dossier · Pasos a seguir"}</h3>
        <span className="rounded-full border border-primary/50 px-2 py-0.5 text-xs text-primary">{statusLabel}</span>
      </div>
      {!paid && <p className="mb-3 text-sm text-muted-foreground">{booking.event_id ? 'Disponible cuando las plazas de esta reserva estén confirmadas.' : 'Disponible cuando la reserva esté pagada o confirmada sin señal.'}</p>}
      {globalEvent && <p className="mb-3 text-sm text-muted-foreground">Un solo enlace para todos los participantes de esta salida. Sus medidas se guardan aquí, no en la ficha de cada cliente.</p>}
      {loading && <p role="status" className="mb-3 text-sm text-muted-foreground">Cargando formulario de la actividad…</p>}
      <fieldset disabled={!paid || busy || loading} className="space-y-4">
        {src && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm text-muted-foreground">
            <span>Datos de la ficha confirmada{src.title ? ` · ${src.title}` : ''}{src.duration ? ` · ${src.duration}` : ''}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => { apply(syncDossier(content(), src)); toast.success('Dossier sincronizado con la ficha'); }}><RefreshCw className="mr-1 h-4 w-4" />Sincronizar con la ficha</Button>
          </div>
        )}
        <label className="block text-sm font-medium text-foreground">Enlace del grupo de WhatsApp de la actividad
          <Input className="mt-1" type="url" placeholder="https://chat.whatsapp.com/..." value={c.whatsappGroup ?? ''} onChange={(e) => setC({ ...c, whatsappGroup: e.target.value })} />
          {c.whatsappGroup?.trim() && !safeWhatsappGroup(c.whatsappGroup) && <span className="mt-1 block text-xs text-destructive">Pega un enlace de invitación de grupo (https://chat.whatsapp.com/…).</span>}
        </label>
        <label className="block text-sm font-medium text-foreground">Qué necesitas (uno por línea)<Textarea className="mt-1" rows={4} value={needs} onChange={(e) => setNeeds(e.target.value)} /></label>
        <label className="block text-sm font-medium text-foreground">Normas de participación (una por línea)<Textarea className="mt-1" rows={4} value={rules} onChange={(e) => setRules(e.target.value)} /></label>
        <div className="border-l-2 border-primary pl-3"><p className="text-xs text-muted-foreground">Formulario del cliente</p><p className="mt-1 text-sm font-medium text-foreground">{formLabel}</p></div>
        <div>
          <p className="mb-2 text-sm font-medium text-foreground">Material que puede pedir el cliente</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">{extraOptions.map((x) => (
            <label key={x} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={(c.extras ?? []).includes(x)} onChange={(e) => toggleExtra(x, e.target.checked)} />{x}</label>
          ))}</div>
          <label className="mt-2 block text-sm text-foreground">Otras opciones (una por línea)<Textarea className="mt-1" rows={2} value={extraText} onChange={(e) => setExtraText(e.target.value)} /></label>
          <p className="mt-1 text-xs text-muted-foreground">El cliente también podrá escribir cualquier otra necesidad.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={save}><Save className="mr-1 h-4 w-4" />Guardar</Button>
          {globalEvent ? <Button type="button" onClick={async () => { const url = await publicLink(); if (url) { await navigator.clipboard.writeText(url); toast.success("Enlace público copiado para todo el grupo"); } }}>Copiar enlace público</Button> : <Button type="button" onClick={sendEmail}><Mail className="mr-1 h-4 w-4" />Enviar por email</Button>}
          <Button type="button" variant="outline" onClick={sendWhatsapp}><MessageCircle className="mr-1 h-4 w-4" />Enviar por WhatsApp</Button>
        </div>
      </fieldset>
      {row && row.participants.length > 0 && (() => { const legacy = row.participants.some((p) => p.docId); return (
        <div className="mt-5 overflow-x-auto">
          <p className="mb-2 text-sm font-medium text-foreground">Participantes registrados ({row.participants.length})</p>
          <table className="w-full text-left text-xs text-foreground">
            <thead className="text-muted-foreground"><tr><th className="p-1">Nombre</th>{legacy && <><th className="p-1">DNI/NIE</th><th className="p-1">Nacimiento</th><th className="p-1">Teléfono</th><th className="p-1">Emergencia</th><th className="p-1">Salud</th></>}{(ferrata || equipmentOnly) && <th className="p-1">Ficha de medidas</th>}{canyoning && <><th className="p-1">Medidas</th><th className="p-1">Neopreno</th><th className="p-1">Escarpín</th></>}{measurements && <th className="p-1">Menores</th>}<th className="p-1">Pide</th></tr></thead>
            <tbody>{row.participants.map((p, i) => (
              <tr key={i} className="border-t border-border"><td className="p-1">{p.fullName}</td>{legacy && <><td className="p-1">{p.docId}</td><td className="p-1">{p.birthDate}</td><td className="p-1">{p.phone}</td><td className="p-1">{p.emergencyName} · {p.emergencyPhone}</td><td className="p-1">{p.health || '—'}</td></>}
                {(ferrata || equipmentOnly) && <td className="p-1">{[p.participantType === 'adult' ? 'Adulto' : p.participantType === 'minor' ? 'Menor' : '', !equipmentOnly && p.heightCm && `Estatura: ${p.heightCm} cm`, !equipmentOnly && p.weightKg && `Peso: ${p.weightKg} kg`, p.waistCm && `Cintura: ${p.waistCm} cm`, p.headCm && `Cabeza: ${p.headCm} cm`].filter(Boolean).join(' · ') || 'Pendiente'}</td>}
                {canyoning && <><td className="p-1">{[p.participantType === 'adult' ? 'Adulto' : p.participantType === 'minor' ? 'Menor' : '', p.heightCm && `${p.heightCm} cm`, p.weightKg && `${p.weightKg} kg`, p.chestCm && `pecho ${p.chestCm} cm`, p.waistCm && `cintura ${p.waistCm} cm`, p.hipCm && `cadera ${p.hipCm} cm`, p.headCm && `cabeza ${p.headCm} cm`, p.footEu && `pie ${p.footEu} EU`].filter(Boolean).join(' · ')}</td><td className="p-1">{p.wetsuitSize || 'Asignar'}</td><td className="p-1">{p.bootieSize || 'Asignar'}</td></>}
                {measurements && <td className="p-1">{p.participantType === 'minor' ? <><p>{p.minorAge} años · {p.guardianName}</p>{p.authorization ? <Button type="button" size="sm" variant="outline" onClick={() => { void downloadAuthorization(p); }}>Ver autorización</Button> : 'Autorización pendiente'}</> : '—'}</td>}
                <td className="p-1">{[...(p.extras ?? []), p.extrasNote].filter(Boolean).join(' · ') || '—'}</td></tr>
            ))}</tbody>
          </table>
        </div>
      ); })()}
    </section>
  );
}

function sheetProfile(sc: Record<string, unknown>): DossierProfile | null {
  if (typeof sc.level !== 'number' || typeof sc.minAge !== 'number' || typeof sc.fitness !== 'string') return null;
  return { level: sc.level, minAge: sc.minAge, fitness: sc.fitness, experience: sc.experience === true, photo: typeof sc.photo === 'string' ? sc.photo : null };
}
