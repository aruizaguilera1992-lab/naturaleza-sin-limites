import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { UserPlus, CheckCircle2, MessageCircle, Users, CalendarDays, Clock, Check, Expand } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { participantErrors, ferrataParticipantErrors, canyoningParticipantErrors, equipmentParticipantErrors, dossierDiscipline, normalizeDossierForm, safeWhatsappGroup, suggestBootie, suggestWetsuit, type DossierContent, type DossierParticipant, type DossierProfile } from '@/lib/activityDossier';
import { LevelVisualStrip } from '@/components/shared/LevelVisualStrip';
import { levelOfferPhotos } from '@/data/levelOffers';
import { ParticipantMeasurements } from '@/components/shared/ParticipantMeasurements';

const blank = (): DossierParticipant => ({ fullName: '' });
type Data = { global?: boolean; content: DossierContent; status: string; registered: number; activity: string; date: string | null; people: string | null };

export default function DossierActividad() {
  const { token = '' } = useParams();
  const [state, setState] = useState<'loading' | 'ok' | 'off'>('loading');
  const [d, setD] = useState<Data | null>(null);
  const [ps, setPs] = useState<DossierParticipant[]>([blank()]);
  const [rulesOk, setRulesOk] = useState(false); const [rgpd, setRgpd] = useState(false);
  const [msg, setMsg] = useState<string | null>(null); const [done, setDone] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [profile, setProfile] = useState<DossierProfile | null>(null); const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const discipline = dossierDiscipline(d?.content.discipline, d?.activity ?? '', d?.content);
  const ferrata = discipline === 'ferratas';
  const canyoning = discipline === 'barranquismo';
  const equipmentOnly = discipline === 'espeleologia' || discipline === 'escalada';
  const measurements = ferrata || canyoning || equipmentOnly;
  const whatsappGroup = safeWhatsappGroup(d?.content.whatsappGroup);

  useEffect(() => {
    (async () => {
      const event = await supabase.rpc('get_event_dossier', { _token: token });
      if ((event.data as { available?: boolean })?.available) return event;
      return supabase.rpc('get_activity_dossier' as never, { _token: token } as never);
    })().then(({ data, error }) => {
      const r = data as unknown as ({ available?: boolean } & Data) | null;
      if (error || !r?.available) { setState('off'); return; }
      setD({ ...r, content: normalizeDossierForm(r.content, dossierDiscipline(r.content.discipline, r.activity, r.content)) }); setState('ok');
      if (r.content.profile) setProfile(r.content.profile);
      if (!r.global) void supabase.functions.invoke('activity-sheet-photo', { body: { dossierToken: token } }).then(({ data: ph }) => {
        const p = ph as { url?: string | null; profile?: DossierProfile } | null;
        if (p?.profile) setProfile(p.profile);
        if (p?.url) setPhotoUrl(p.url);
      });
    });
  }, [token]);

  const upd = (i: number, k: keyof DossierParticipant, v: string) => setPs(ps.map((p, j) => {
    if (j !== i) return p;
    const num = ['heightCm', 'weightKg', 'chestCm', 'waistCm', 'hipCm', 'footEu', 'headCm', 'minorAge'].includes(k);
    const n = { ...p, [k]: num ? (v ? Number(v) : null) : v } as DossierParticipant;
    if (k === 'minorAge') n.participantType = n.minorAge == null ? '' : n.minorAge < 18 ? 'minor' : 'adult';
    return { ...n, wetsuitSize: suggestWetsuit(n), bootieSize: suggestBootie(n.footEu) };
  }));
  const attach = async (i: number, file: File) => {
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) { setMsg('Adjunta una autorización PDF, JPG o PNG de hasta 5 MB.'); return; }
    setUploading(i); setMsg(null);
    try {
      const body = new FormData(); body.append('token', token); body.append('file', file);
      const { data, error } = await supabase.functions.invoke('dossier-authorization', { body });
      if (error || !data?.path) { setMsg('No se pudo adjuntar la autorización. Inténtalo de nuevo.'); return; }
      setPs((current) => current.map((p, j) => j === i ? { ...p, authorization: { path: data.path, name: data.name } } : p));
    } catch { setMsg('No se pudo adjuntar la autorización. Inténtalo de nuevo.'); }
    finally { setUploading(null); }
  };
  const submit = async () => {
    const errs = ps.map((p) => [...participantErrors(p), ...(canyoning ? canyoningParticipantErrors(p) : ferrata ? ferrataParticipantErrors(p) : equipmentOnly ? equipmentParticipantErrors(p) : [])]).map((e) => e.join(', ')).filter(Boolean);
    if (errs.length) { setMsg(`Revisa: ${errs.join(' · ')}`); return; }
    if (!rulesOk || !rgpd) { setMsg('Acepta las normas y el tratamiento de los datos.'); return; }
    setBusy(true); setMsg(null);
    const { data } = await supabase.rpc((d?.global ? 'add_event_dossier_participant' : 'add_dossier_participant') as never, { _token: token, _participant: ps[0], _rgpd: true } as never);
    setBusy(false);
    const res = data as unknown as { ok?: boolean; registered?: number } | null;
    if (res?.ok) {
      setDone(ps[0].fullName.trim()); setD((cur) => cur && { ...cur, registered: res.registered ?? cur.registered + 1 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else setMsg('No se pudo enviar. Revisa los datos o escríbenos por WhatsApp.');
  };
  const another = () => { setPs([blank()]); setRulesOk(false); setRgpd(false); setDone(null); setMsg(null); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const f = (i: number, k: keyof DossierParticipant, label: string, type = 'text') => (
    <label className="block text-sm text-foreground">{label}<Input className="mt-1 bg-background" type={type} value={(ps[i][k] as string | number | null) ?? ''} maxLength={120} onChange={(e) => upd(i, k, e.target.value)} /></label>
  );
  return (
    <div className="min-h-screen bg-background">
      <Helmet><title>Pasos a seguir | Naturaleza Sin Límites</title><meta name="robots" content="noindex, nofollow" /></Helmet>
      <Navbar />
      <main className="container mx-auto max-w-3xl px-4 pt-44 sm:pt-48 md:pt-32 lg:pt-40 pb-16">
        {state === 'loading' && <p className="text-muted-foreground">Cargando…</p>}
        {state === 'off' && <div className="rounded-xl border border-border bg-card p-8 text-center"><h1 className="font-heading text-2xl font-bold text-foreground">Este enlace ya no está disponible</h1><p className="mt-2 text-muted-foreground">Escríbenos por WhatsApp y te enviamos uno nuevo.</p></div>}
        {state === 'ok' && d && (<div className="space-y-6">
          <header>
            <p className="text-xs uppercase tracking-[0.2em] text-primary">Pasos a seguir</p>
            <h1 className="mt-2 font-heading text-3xl sm:text-4xl font-bold text-foreground">{d.activity}</h1>
            {(() => { const n = parseNotes(d.content.notes); const facts = [d.date && { icon: CalendarDays, text: new Date(d.date).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }, n.duration && { icon: Clock, text: n.duration }].filter(Boolean) as { icon: typeof Clock; text: string }[];
              return (<>
                {facts.length > 0 && <ul className="mt-5 flex flex-wrap gap-2">{facts.map(({ icon: I, text }) => <li key={text} className="flex items-center gap-2 rounded-full border border-border bg-muted/40 px-3 py-1.5 text-sm text-foreground"><I className="h-4 w-4 text-primary" />{text}</li>)}</ul>}
                {profile && <LevelVisualStrip className="mt-6 w-full" level={profile.level} minAge={profile.minAge} fitness={profile.fitness} experience={profile.experience} />}
                <div className="mt-6">{(() => { const stock = profile?.photo && !profile.photo.startsWith('storage:') ? levelOfferPhotos[profile.photo] : null; const src = photoUrl ?? stock?.src; return src ? <figure className="overflow-hidden rounded-xl border border-border"><Dialog><DialogTrigger asChild><button type="button" className="group relative block w-full" aria-label="Ver la imagen en grande"><img src={src} alt={stock?.alt ?? d.activity} className="h-56 w-full object-cover object-top sm:h-72 md:h-80" loading="lazy" /><span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-background/95 to-transparent pb-3 pt-10 text-sm font-semibold text-foreground"><Expand className="h-4 w-4 text-primary" />Pulsa para ver la imagen completa</span></button></DialogTrigger><DialogContent className="max-h-[95vh] max-w-5xl overflow-auto p-2"><DialogTitle className="sr-only">{d.activity}</DialogTitle><img src={src} alt={stock?.alt ?? d.activity} className="h-auto w-full rounded-md" /></DialogContent></Dialog>{stock && <figcaption className="px-3 py-2 text-xs text-muted-foreground">Foto ilustrativa: <a href={stock.fuente} target="_blank" rel="noopener noreferrer" className="underline">{stock.autor}</a>, {stock.licencia}</figcaption>}</figure> : null; })()}</div>
                {n.other.map((l) => <p key={l} className="mt-3 text-sm text-muted-foreground">{l}</p>)}
              </>); })()}
          </header>
          {done && <div className="rounded-xl border border-primary/50 bg-primary/10 p-5 text-foreground"><p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5 text-primary" />Datos de {done} recibidos. ¡Gracias!</p><p className="mt-1 text-sm text-muted-foreground">Si tienes que corregir algo, escríbenos por WhatsApp.</p><Button className="mt-3" variant="outline" onClick={another}><UserPlus className="mr-1 h-4 w-4" />Registrar a otra persona</Button></div>}
          {whatsappGroup && <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/50 bg-card p-5"><div><h2 className="font-heading text-lg font-semibold text-foreground">Grupo de WhatsApp de la actividad</h2><p className="text-sm text-muted-foreground">Avisos, hora y punto de encuentro con el guía y el grupo.</p></div><Button asChild><a href={whatsappGroup} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-1 h-4 w-4" />Unirme al grupo</a></Button></section>}
          <section className="grid gap-4 md:grid-cols-3">
            {parseNotes(d.content.notes).includes.length > 0 && <details className="group self-start rounded-xl border border-border bg-card p-5"><summary className="flex cursor-pointer list-none items-center justify-between font-heading text-lg font-semibold text-foreground">Incluye<span aria-hidden="true" className="text-primary transition-transform group-open:rotate-180">▾</span></summary><ul className="mt-3 space-y-2">{parseNotes(d.content.notes).includes.map((it) => <li key={it} className="flex gap-2 text-sm text-foreground"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{it}</li>)}</ul></details>}
            <details className="group self-start rounded-xl border border-border bg-card p-5"><summary className="flex cursor-pointer list-none items-center justify-between font-heading text-lg font-semibold text-foreground">Qué necesitas<span aria-hidden="true" className="text-primary transition-transform group-open:rotate-180">▾</span></summary><div className="mt-3"><ul className="list-disc space-y-1 pl-5 text-foreground">{d.content.needs.map((n, i) => <li key={i}>{n}</li>)}</ul></div></details>
            <details className="group self-start rounded-xl border border-border bg-card p-5"><summary className="flex cursor-pointer list-none items-center justify-between font-heading text-lg font-semibold text-foreground">Normas de participación<span aria-hidden="true" className="text-primary transition-transform group-open:rotate-180">▾</span></summary><div className="mt-3"><ul className="list-disc space-y-1 pl-5 text-foreground">{d.content.rules.map((n, i) => <li key={i}>{n}</li>)}</ul></div></details>
          </section>
          <p className="flex items-start gap-3 rounded-xl border-2 border-primary bg-primary/10 p-5 text-base font-semibold text-foreground"><Users className="mt-0.5 h-6 w-6 shrink-0 text-primary" /><span>Cada participante rellena sus propios datos con este enlace. Compártelo en el grupo de WhatsApp. {d.registered > 0 && <span className="font-semibold">Ya se han registrado {d.registered}{Number(d.people) > 0 ? ` de ${Number(d.people)}` : ''} participantes.</span>}</span></p>
          {!done && <section className="rounded-lg border border-border bg-card p-5"><h2 className="font-heading text-lg font-semibold text-foreground">{canyoning ? 'Ficha de medidas · Barranquismo' : ferrata ? 'Ficha de medidas · Vía ferrata' : discipline === 'espeleologia' ? 'Ficha de participación · Espeleología' : discipline === 'escalada' ? 'Ficha de participación · Escalada' : 'Ficha de participación'}</h2>
            {measurements && <><p className="mt-1 font-heading text-sm text-primary">Naturaleza Sin Límites</p><p className="mt-2 text-sm text-muted-foreground">Rellena tus datos. Si registras a un menor a tu cargo, envía su ficha y después pulsa «Registrar a otra persona». Estas medidas nos ayudan a preparar el equipo y valorar si el recorrido se adapta a cada persona.</p></>}
            <div className="mt-4 space-y-5">{ps.map((_, i) => (
              <fieldset key={i} disabled={uploading !== null || busy} className="min-w-0 rounded-lg border border-border p-4"><legend className="px-2 font-heading text-sm font-semibold text-primary">Datos del participante</legend>
                {f(i, 'fullName', 'Nombre y apellidos')}
                {measurements && <ParticipantMeasurements canyoning={canyoning} equipmentOnly={equipmentOnly} participant={ps[i]} index={i} update={(key, value) => upd(i, key, value)} attach={(file) => { void attach(i, file); }} uploading={uploading === i} />}
                {<div className="mt-3"><p className="text-sm font-medium text-foreground">¿Necesitas algo más?</p>
                  {(d.content.extras?.length ?? 0) > 0 && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">{(d.content.extras ?? []).map((x) => <label key={x} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={(ps[i].extras ?? []).includes(x)} onChange={(e) => setPs(ps.map((p, j) => (j === i ? { ...p, extras: e.target.checked ? [...(p.extras ?? []), x] : (p.extras ?? []).filter((y) => y !== x) } : p)))} />{x}</label>)}</div>}
                  <div className="mt-2">{f(i, 'extrasNote', 'Otra necesidad (opcional)')}</div></div>}
              </fieldset>))}
            </div>
            <div className="mt-5 space-y-2 text-sm text-foreground">
              <label className="flex gap-2"><input type="checkbox" checked={rulesOk} onChange={(e) => setRulesOk(e.target.checked)} />He leído y acepto las normas de participación.</label>
              <label className="flex gap-2"><input type="checkbox" checked={rgpd} onChange={(e) => setRgpd(e.target.checked)} />Autorizo el uso de estos datos solo para preparar la actividad, según la política de privacidad.</label>
            </div>
            {msg && <p className="mt-3 text-sm text-destructive">{msg}</p>}
            <Button className="mt-4 w-full" disabled={busy || uploading !== null} onClick={submit}>Enviar mis datos</Button>
          </section>}
        </div>)}
      </main>
      <Footer />
    </div>
  );
}

function parseNotes(text?: string) {
  const out = { duration: '', includes: [] as string[], other: [] as string[] };
  for (const line of (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(Duración|Incluido):\s*(.*)$/);
    if (m?.[1] === 'Duración') out.duration = m[2];
    else if (m?.[1] === 'Incluido') out.includes = m[2].split(/\.\s*,\s*|,\s+(?=[A-ZÁÉÍÓÚÑ])/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean);
    else out.other.push(line);
  }
  return out;
}
