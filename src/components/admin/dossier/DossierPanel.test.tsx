import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DossierPanel } from './DossierPanel';

const fixture = vi.hoisted(() => ({ category: 'vias-ferratas', saved: null as Record<string, unknown> | null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: (table: string) => {
    const query = {
      select: () => query, eq: () => query, limit: () => query,
      insert: (payload: Record<string, unknown>) => { fixture.saved = payload; return query; },
      update: (payload: Record<string, unknown>) => { fixture.saved = payload; return query; },
      single: async () => ({ data: { id: 'dossier', token: 'token', status: 'borrador', ...fixture.saved, participants: [] }, error: null }),
      maybeSingle: async () => ({ data: table === 'activity_events' ? { category: fixture.category, title: 'Ruta confirmada', rules: 'Seguir al guía', catalog_snapshot: { bring: ['Agua'] } } : { state: 'confirmada' }, error: null }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve),
    };
    return query;
  },
} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(() => { fixture.saved = null; });
afterEach(cleanup);

it.each([
  ['vias-ferratas', 'ferratas', false, true],
  ['barranquismo', 'barranquismo', true, false],
  ['espeleologia', 'espeleologia', false, false],
  ['escalada', 'escalada', false, false],
])('guarda el formulario de %s en la reserva pública verificada', async (category, discipline, canyoning, ferrata) => {
  fixture.category = category;
  render(<DossierPanel booking={{ id: 'reserva-verificada', activity: 'Ruta confirmada', contact: '', status: 'confirmada', event_id: 'salida' }} verifiedSeatState="confirmada" />);
  const save = screen.getByRole('button', { name: /^Guardar$/ });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  await waitFor(() => expect(fixture.saved).toMatchObject({ booking_id: 'reserva-verificada', content: { discipline, canyoning, ferrata, needs: ['Agua'], rules: ['Seguir al guía'] } }));
});

it('no guarda un dossier de grupo abierto sin plazas verificadas', async () => {
  render(<DossierPanel booking={{ id: 'reserva-pendiente', activity: 'Vía ferrata', contact: '', status: 'confirmada', paid_amount_cents: 1650, event_id: 'salida' }} verifiedSeatState="bloqueada" />);
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  const save = screen.getByRole('button', { name: /^Guardar$/ });
  expect(save).toBeDisabled();
  fireEvent.click(save);
  expect(fixture.saved).toBeNull();
});
it('guarda un único dossier en la salida y no en una reserva', async () => {
  fixture.category = 'vias-ferratas';
  render(<DossierPanel globalEvent booking={{ id: 'salida', event_id: 'salida', activity: 'Ruta confirmada', contact: '', status: 'publicada' }} />);
  const save = screen.getByRole('button', { name: /^Guardar$/ });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  await waitFor(() => expect(fixture.saved).toMatchObject({ event_id: 'salida', content: { discipline: 'ferratas' } }));
  expect(fixture.saved).not.toHaveProperty('booking_id');
});
