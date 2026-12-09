import { expect, it } from 'vitest';
import { canPrepareDossier } from './dossierEligibility';

it('permite el dossier de una reserva pública con plazas verificadas', () => {
  expect(canPrepareDossier({ event_id: 'salida', status: 'confirmada', paid_amount_cents: 1650 }, 'confirmada')).toBe(true);
});
it('no habilita una reserva pública bloqueada aunque figure pagada', () => {
  expect(canPrepareDossier({ event_id: 'salida', status: 'confirmada', paid_amount_cents: 1650 }, 'bloqueada')).toBe(false);
});
it('no habilita una reserva pública liberada ni sin verificar plazas', () => {
  const booking = { event_id: 'salida', status: 'confirmada', paid_amount_cents: 1650 };
  expect(canPrepareDossier(booking, 'liberada')).toBe(false);
  expect(canPrepareDossier(booking)).toBe(false);
});
it('conserva la confirmación privada sin señal', () => {
  expect(canPrepareDossier({ event_id: null, status: 'confirmada', paid_amount_cents: null })).toBe(true);
  expect(canPrepareDossier({ event_id: null, status: 'pendiente', paid_amount_cents: null })).toBe(false);
});