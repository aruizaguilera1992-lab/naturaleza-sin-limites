import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { sheetPhotoPaths } from '../_shared/activitySheetPhotos.ts';

// The catalog-photos bucket is admin-only; a customer gets a short-lived signed URL
// only for the own photo of a sheet they hold a valid (sent, unexpired) token for.
// A dossier link (sent, unexpired) may also show the photo of the private sheet behind its booking.
const schema = z.union([z.object({ token: z.string().min(32).max(200) }).strict(), z.object({ dossierToken: z.string().min(32).max(200) }).strict()]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const PREFIX = 'storage:';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  let raw: unknown; try { raw = await req.json(); } catch { return json({ error: 'Datos no válidos' }, 400); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return json({ error: 'Datos no válidos' }, 400);
  const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Configuración no disponible' }, 500);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let s: { content: any } | null = null;
  if ('token' in parsed.data) {
    const { data } = await db.from('activity_sheets').select('content, status, expires_at').eq('token', parsed.data.token).maybeSingle();
    if (data && data.status === 'enviada' && !(data.expires_at && new Date(data.expires_at) < new Date())) s = data;
  } else {
    const { data: d } = await db.from('activity_dossiers').select('booking_id, status, expires_at').eq('token', parsed.data.dossierToken).maybeSingle();
    if (d && ['enviado', 'completado'].includes(d.status) && !(d.expires_at && new Date(d.expires_at) < new Date())) {
      const { data } = await db.from('activity_sheets').select('content').eq('booking_id', d.booking_id).limit(1).maybeSingle();
      s = data;
    }
  }
  if (!s) return json({ url: null, urls: {} });
  const photo = typeof s.content?.photo === 'string' ? s.content.photo : '';
  const c = s.content ?? {};
  // Dossier callers also get the sheet's level strip and photo key (no prices or personal data).
  const profile = 'dossierToken' in parsed.data && typeof c.level === 'number' && typeof c.minAge === 'number' && typeof c.fitness === 'string'
    ? { level: c.level, minAge: c.minAge, fitness: c.fitness, experience: c.experience === true, photo: photo || null, title: typeof c.title === 'string' ? c.title : null }
    : undefined;
  // «Sin foto» and illustrative selections must never sign catalog photos.
  if (!photo.startsWith(PREFIX) || photo === PREFIX) return json({ url: null, urls: {}, profile });
  const gallery = Array.isArray(s.content?.gallery) ? s.content.gallery : [];
  let catalogPhotos: unknown = [];
  // Fichas guardadas antes de la galería: usa las fotos actuales de su recorrido del catálogo.
  const base = typeof s.content?.base === 'string' ? s.content.base : '';
  if (!gallery.length && base.startsWith('catalog:')) {
    const { data: entry } = await db.from('catalog_entries').select('photos').eq('key', base.slice('catalog:'.length)).maybeSingle();
    catalogPhotos = entry?.photos ?? [];
  }
  const paths = sheetPhotoPaths(photo, gallery, catalogPhotos);
  const urls: Record<string, string> = {};
  for (const path of paths) {
    if (!/^[a-zA-Z0-9/_.-]+$/.test(path) || path.includes('..')) continue;
    const { data } = await db.storage.from('catalog-photos').createSignedUrl(path, 60 * 60);
    if (data?.signedUrl) urls[path] = data.signedUrl;
  }
  const main = photo.startsWith(PREFIX) ? photo.slice(PREFIX.length) : '';
  return json({ url: urls[main] ?? null, urls, profile });
});
