import { PGlite } from 'npm:@electric-sql/pglite@0.3.14';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';

Deno.test('global outing dossier has one link, private counts and independent append-only submissions', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid';
      CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS 'SELECT false';
      CREATE FUNCTION public.gen_random_bytes(n int) RETURNS bytea LANGUAGE sql AS $$SELECT decode(repeat('ab',n),'hex')$$;
      CREATE TABLE public.activity_events(id uuid PRIMARY KEY, title text, category text, starts_at timestamptz, status text, capacity_total int);
      CREATE TABLE public.activity_event_bookings(event_id uuid, participants int, state text);
      INSERT INTO public.activity_events VALUES ('11111111-1111-4111-8111-111111111111','Ferrata global','vias-ferratas',now(),'publicada',6);`);
    await db.exec(await Deno.readTextFile('drizzle/migrations/0048_global_event_dossiers.sql'));
    await db.exec(await Deno.readTextFile('drizzle/migrations/0049_general_event_dossier_participants.sql'));
    await db.exec(`INSERT INTO public.event_dossiers(event_id,status) VALUES ('11111111-1111-4111-8111-111111111111','enviado');`);
    await assertRejects(() => db.exec(`INSERT INTO public.event_dossiers(event_id,token) VALUES ('11111111-1111-4111-8111-111111111111','another-token');`));
    const participant = { fullName: 'Persona Uno', minorAge: 30, waistCm: 80, headCm: 56, heightCm: 170, weightKg: 65 };
    const submit = async (p: unknown) => (await db.query<{ result: { ok: boolean; registered: number } }>(`SELECT public.add_event_dossier_participant(repeat('ab',24),$1::jsonb,true) AS result`, [JSON.stringify(p)])).rows[0].result;
    assertEquals((await submit({ ...participant, headCm: null })).ok, false);
    assertEquals((await submit({ ...participant, minorAge: 14 })).ok, false);
    assertEquals((await submit(participant)).registered, 1);
    assertEquals((await submit({ ...participant, fullName: 'Persona Dos' })).registered, 2);
    const publicData = (await db.query<{ result: Record<string, unknown> }>(`SELECT public.get_event_dossier(repeat('ab',24)) AS result`)).rows[0].result;
    assertEquals(publicData.registered, 2);
    assertEquals('participants' in publicData, false);
    assertEquals(JSON.stringify(publicData).includes('Persona Uno'), false);
    const saved = (await db.query<{ participants: { fullName: string }[] }>('SELECT participants FROM public.event_dossiers')).rows[0];
    assertEquals(saved.participants.map(p => p.fullName), ['Persona Uno', 'Persona Dos']);
    assertEquals((await db.query<{ allowed: boolean }>(`SELECT has_table_privilege('anon','public.event_dossiers','SELECT') AS allowed`)).rows[0].allowed, false);

    await db.exec(`INSERT INTO public.activity_events VALUES ('22222222-2222-4222-8222-222222222222','Senderismo global','senderismo',now(),'publicada',8);
      INSERT INTO public.event_dossiers(event_id,token,status) VALUES ('22222222-2222-4222-8222-222222222222',repeat('cd',24),'enviado');`);
    const general = (await db.query<{ result: { ok: boolean; registered: number } }>(`SELECT public.add_event_dossier_participant(repeat('cd',24),'{"fullName":"Senderista Sin Medidas"}'::jsonb,true) AS result`)).rows[0].result;
    assertEquals(general, { ok: true, registered: 1 });
    const generalSaved = (await db.query<{ participants: Record<string, unknown>[] }>(`SELECT participants FROM public.event_dossiers WHERE token=repeat('cd',24)`)).rows[0].participants[0];
    assertEquals(generalSaved.fullName, 'Senderista Sin Medidas');
    assertEquals('minorAge' in generalSaved, false);
    assertEquals('waistCm' in generalSaved, false);
    assertEquals('headCm' in generalSaved, false);
  } finally { await db.close(); }
});