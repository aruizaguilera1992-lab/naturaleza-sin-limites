import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { sendTrackedNotification } from '../_shared/email.ts';
import { renderDossierEmail } from '../_shared/dossierEmail.ts';
import { isTrustedSiteOrigin } from '../_shared/siteOrigins.ts';
import { appleMapsUrl, extractUrl, googleMapsUrl, isShortMapLink, resolveMapsLink, textWithoutUrl } from '../_shared/meetingPointLinks.ts';

const schema = z.object({ id: z.string().uuid(), email: z.string().email().max(254), origin: z.string().url().max(300), send_id: z.string().uuid() }).strict();
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  let raw: unknown; try { raw = await req.json(); } catch { return json({ error: 'Datos no válidos' }, 400); }
  const parsed = schema.safeParse(raw); if (!parsed.success) return json({ error: 'Datos no válidos' }, 400);
  const p = parsed.data; if (!isTrustedSiteOrigin(p.origin)) return json({ error: 'Origen no permitido' }, 400);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: auth } = await db.auth.getUser(req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '');
  if (!auth?.user) return json({ error: 'Sesión no válida' }, 401);
  const { data: role } = await db.rpc('has_role', { _user_id: auth.user.id, _role: 'admin' }); if (!role) return json({ error: 'No autorizado' }, 403);
  const { data: d } = await db.from('activity_dossiers').select('id, token, content, booking_id, status, bookings(activity, preferred_date, name)').eq('id', p.id).maybeSingle();
  if (!d) return json({ error: 'Dossier no encontrado' }, 404);
  const b = (d as any).bookings ?? {}; const c = (d.content ?? {}) as any;
  const origin = new URL(p.origin).origin; const link = `${origin}/dossier/${d.token}`;
  const li = (arr: unknown) => (Array.isArray(arr) ? arr : []).map((x) => `<li style="margin:0 0 6px">${esc(x)}</li>`).join('');
  const mapBtn = 'display:inline-block;margin:6px 8px 0 0;padding:8px 14px;border-radius:6px;font-size:13px;font-weight:bold;text-decoration:none';
  const waGroup = /^https:\/\/chat\.whatsapp\.com\/(invite\/)?[A-Za-z0-9]{10,40}\/?$/.test(String(c.whatsappGroup ?? '').trim()) ? String(c.whatsappGroup).trim() : null;
  const sched = (await Promise.all((Array.isArray(c.schedule) ? c.schedule : []).map(async (s: any) => {
    const label = String(s.label ?? '');
    const url = extractUrl(label);
    const target = url && isShortMapLink(url) ? await resolveMapsLink(url) : null;
    const base = textWithoutUrl(label).replace(/\s*[:;,]\s*$/, '') || 'Punto de quedada';
    const name = target?.name && !base.toLowerCase().includes(target.name.toLowerCase()) ? target.name : null;
    // Apple Maps solo sirve con coordenadas o con un nombre legible; con un
    // enlace de Google sin resolver no se puede abrir nada ahí.
    const appleHref = canOpenInAppleMaps(label, target) ? appleMapsUrl(label, target) : null;
    const btns = url ? `<div><a href="${esc(googleMapsUrl(label))}" style="${mapBtn};background:#FF6B35;color:#ffffff">Abrir en Google Maps</a>${appleHref ? `<a href="${esc(appleHref)}" style="${mapBtn};background:#1A1A1A;color:#ffffff">Abrir en Apple Maps</a>` : ''}</div>` : '';
    return `<tr><td style="padding:6px 12px 6px 0;color:#FF6B35;font-weight:bold;white-space:nowrap">${esc(s.time)}</td><td style="padding:6px 0">${esc(name ? `${base} — ${name}` : base)}${btns}</td></tr>`;
  }))).join('');
  const html = renderDossierEmail({ activity: String(b.activity ?? 'Tu actividad'), date: b.preferred_date ? String(b.preferred_date) : null, link, needs: Array.isArray(c.needs) ? c.needs : [], rules: Array.isArray(c.rules) ? c.rules : [], scheduleRows: sched, whatsappGroup: waGroup, canyoning: !!c.canyoning });
  await db.from('activity_dossiers').update({ status: d.status === 'completado' ? 'completado' : 'enviado', sent_at: new Date().toISOString() }).eq('id', d.id);
  try {
    const r = await sendTrackedNotification(db, { kind: 'dossier_actividad', dedupeKey: `dossier:${d.id}:${p.send_id}`, recipients: [p.email], subject: `Pasos a seguir: ${String(b.activity ?? 'tu actividad').slice(0, 150)}`, html, bookingId: d.booking_id });
    return json({ ok: ['enviado', 'ya_enviado'].includes(r.status), status: r.status, error: r.error });
  } catch (e) { return json({ error: 'No se pudo enviar', details: String(e) }, 500); }
});
