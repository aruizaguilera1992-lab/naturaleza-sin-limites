import { describe, expect, it } from 'vitest';
import { englishOffersFor } from './englishPages';
import { levelOffersFor } from './levelOffers';
import { espeleologiaPublicada } from './espeleologia';

describe('English offers retain existing commercial terms', () => {
  it.each(['canyoning', 'ferratas'] as const)('%s keeps prices, ages and experience requirements', (discipline) => {
    const source = levelOffersFor(discipline === 'canyoning' ? 'barranquismo' : 'ferratas');
    const translated = englishOffersFor(discipline);
    expect(translated.map(o => [o.id, o.price, o.minAge, o.experience])).toEqual(
      source.map(o => [o.id, o.precioDesde, o.edadMinima, o.experienciaPrevia]),
    );
    expect(translated.filter(o => o.price === null)).toHaveLength(2);
  });
  it('caving keeps the published offers and their per-person starting prices', () => {
    expect(englishOffersFor('caving').map(o => [o.id, o.price, o.minAge, o.experience])).toEqual(
      espeleologiaPublicada().map(o => [o.id, o.precioDesde, o.requisitos.edadMinima, o.requisitos.experienciaPrevia]),
    );
  });
});