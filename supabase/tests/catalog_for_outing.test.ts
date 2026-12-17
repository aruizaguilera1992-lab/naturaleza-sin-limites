import { PGlite } from 'npm:@electric-sql/pglite@0.3.14';
import { assertEquals } from 'jsr:@std/assert@1';

Deno.test('public catalog sheet: allowed fields only, boolean experience, bring and explicit null price', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE public.catalog_entries(key text PRIMARY KEY, data jsonb NOT NULL DEFAULT '{}', photos text[] NOT NULL DEFAULT '{}');`);
    await db.exec(await Deno.readTextFile('drizzle/migrations/0064_catalog_for_outing_public_model.sql'));
    const put = (key: string, data: unknown, photos: string[] = []) =>
      db.query(`INSERT INTO public.catalog_entries(key,data,photos) VALUES ($1,$2::jsonb,$3::text[])`, [key, JSON.stringify(data), photos]);
    const get = async (category: string, slug: string) =>
      (await db.query<{ r: Record<string, unknown> | null }>(`SELECT public.get_catalog_for_outing($1,$2) AS r`, [category, slug])).rows[0].r;

    // Datos ficticios de prueba.
    await put('ferratas:ferrata-alfarnatura', {
      name: 'Vía Ferrata Alfarnatura', grade: 'K2', duration: '1–2 h', pricePerPersonEuros: 35, minAge: 8, experience: false,
      requirements: ['Desde 8'], highlights: ['Desde 10 años'], bring: ['Agua'], includes: ['Casco'],
      rules: 'Normas internas', steps: 'Pasos internos', notes: 'Nota privada', internalContact: '600000000',
    }, ['ferratas_alfarnatura/portada.jpg', 'ferratas_alfarnatura/otra.jpg']);
    await put('barranquismo:rio-lentegi', { name: 'Lentegí Clásico', pricePerPersonEuros: null, experience: true, summary: '   ' });
    await put('ferratas:ferrata-el-chorro', { duration: '3–4 h' });
    await put('barranquismo:ref-ruta-documental', { name: 'Referencia', pricePerPersonEuros: 40 });
    await put('barranquismo:original-zarzalones', { name: 'Original', pricePerPersonEuros: 40 });
    await put('custom:barranquismo:abc', { name: 'Actividad nueva', pricePerPersonEuros: 40 });

    const a = await get('vias-ferratas', 'ferrata-alfarnatura');
    assertEquals(a, {
      key: 'ferratas:ferrata-alfarnatura', name: 'Vía Ferrata Alfarnatura', grade: 'K2', duration: '1–2 h',
      pricePerPersonEuros: 35, minAge: 8, experience: false, requirements: ['Desde 8'], highlights: ['Desde 10 años'],
      bring: ['Agua'], includes: ['Casco'], imagePath: 'ferratas_alfarnatura/portada.jpg',
    });

    // Precio vaciado a propósito: null explícito, distinto de campo ausente.
    const l = await get('barranquismo', 'rio-lentegi');
    assertEquals(l, { key: 'barranquismo:rio-lentegi', name: 'Lentegí Clásico', pricePerPersonEuros: null, experience: true });
    const c = await get('vias-ferratas', 'ferrata-el-chorro');
    assertEquals(c, { key: 'ferratas:ferrata-el-chorro', duration: '3–4 h' });
    assertEquals('pricePerPersonEuros' in c!, false);

    // Referencias, originales, actividades nuevas y categorías sin catálogo nunca se sirven.
    assertEquals(await get('barranquismo', 'ref-ruta-documental'), null);
    assertEquals(await get('barranquismo', 'original-zarzalones'), null);
    assertEquals(await get('barranquismo', 'abc'), null);
    assertEquals(await get('custom', 'barranquismo:abc'), null);
    assertEquals(await get('escalada', 'ferrata-alfarnatura'), null);
    assertEquals(await get('vias-ferratas', 'no-existe'), null);
  } finally { await db.close(); }
});
