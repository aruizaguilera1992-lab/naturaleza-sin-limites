import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { authorizationExtension, dossierAuthorizationPath, supportsDossierAuthorization, MAX_FILE_BYTES } from './validation.ts';

const BUCKET = 'dossier-authorizations';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const downloadSchema = z.object({ dossierId: z.string().uuid(), path: z.string().max(200) }).strict();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Servicio no disponible' }, 500);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    if (!(req.headers.get('content-type') ?? '').includes('multipart/form-data')) {
      const parsed = downloadSchema.safeParse(await req.json());
      if (!parsed.success) return json({ error: 'Datos no válidos' }, 400);
      const jwt = req.headers.get('authorization')?.replace(/^Bearer /, '');
      if (!jwt) return json({ error: 'Acceso no autorizado' }, 401);
      const { data: user, error } = await db.auth.getUser(jwt);
      if (error || !user.user) return json({ error: 'Acceso no autorizado' }, 401);
      const { data: admin } = await db.rpc('has_role', { _user_id: user.user.id, _role: 'admin' });
      if (admin !== true) return json({ error: 'Acceso no autorizado' }, 403);
      const { data: privateDossier } = await db.from('activity_dossiers').select('participants').eq('id', parsed.data.dossierId).maybeSingle();
      const dossier = privateDossier ?? (await db.from('event_dossiers').select('participants').eq('id', parsed.data.dossierId).maybeSingle()).data;
      if (!dossier || !dossierAuthorizationPath(parsed.data.dossierId, parsed.data.path) || !dossier.participants.some((p: { authorization?: { path?: string } }) => p.authorization?.path === parsed.data.path)) return json({ error: 'Archivo no disponible' }, 404);
      const { data, error: signError } = await db.storage.from(BUCKET).createSignedUrl(parsed.data.path, 60);
      if (signError || !data) return json({ error: 'Archivo no disponible' }, 404);
      return json({ url: data.signedUrl });
    }
    if (Number(req.headers.get('content-length') ?? 0) > MAX_FILE_BYTES + 4096) return json({ error: 'El archivo supera 5 MB' }, 413);
    const form = await req.formData();
    const token = form.get('token'); const file = form.get('file');
    if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token) || !(file instanceof File)) return json({ error: 'Datos no válidos' }, 400);
    if (!file.size || file.size > MAX_FILE_BYTES) return json({ error: 'Adjunta un archivo de hasta 5 MB' }, 400);
    const { data: privateDossier } = await db.from('activity_dossiers').select('id, status, expires_at, booking_id, content').eq('token', token).maybeSingle();
    const dossier = privateDossier ?? (await db.from('event_dossiers').select('id, status, expires_at, event_id, content').eq('token', token).maybeSingle()).data;
    if (!dossier || !['enviado', 'completado'].includes(dossier.status) || (dossier.expires_at && new Date(dossier.expires_at) < new Date())) return json({ error: 'Enlace no disponible' }, 403);
    const booking = 'booking_id' in dossier ? (await db.from('bookings').select('activity').eq('id', dossier.booking_id).maybeSingle()).data : { activity: (await db.from('activity_events').select('title').eq('id', dossier.event_id).maybeSingle()).data?.title };
    if (!supportsDossierAuthorization(dossier.content, booking?.activity ?? '')) return json({ error: 'Actividad no válida' }, 403);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const extension = authorizationExtension(file.type, bytes);
    if (!extension) return json({ error: 'Adjunta PDF, JPG o PNG válidos' }, 400);
    const { data: files, error: listError } = await db.storage.from(BUCKET).list(dossier.id, { limit: 60 });
    if (listError || (files?.length ?? 0) >= 60) return json({ error: 'No se pueden adjuntar más archivos; contacta con el guía' }, 400);
    const path = `${dossier.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: file.type, upsert: false });
    if (uploadError) return json({ error: 'No se pudo adjuntar el archivo' }, 500);
    return json({ path, name: file.name.slice(0, 120) });
  } catch { return json({ error: 'No se pudo procesar la solicitud' }, 400); }
});