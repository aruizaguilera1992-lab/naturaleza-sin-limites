import { describe, it, expect } from 'vitest';
import { levelRoutes, levelRouteHref, routesForLevel, shownAge, shownDuration, findLevelRoute } from './levelRoutes';
import { getActivityProfile } from './activityProfiles';

describe('recorridos por nivel', () => {
  it('recuento por nivel según la categoría explícita del catálogo', () => {
    const n = (l: string) => routesForLevel(l).length;
    expect([n('barranquismo-iniciacion'), n('barranquismo-intermedio'), n('barranquismo-avanzado')]).toEqual([7, 12, 7]);
    expect([n('ferratas-iniciacion'), n('ferratas-intermedio'), n('ferratas-avanzado')]).toEqual([8, 14, 1]);
  });
  it('cada ficha enlazada existe; las demás usan el detalle compacto', () => {
    for (const r of levelRoutes) {
      if (r.profile) expect(getActivityProfile(r.profile.category, r.profile.slug)).toBeTruthy();
      expect(levelRouteHref(r)).toBe(r.profile ? `/actividades/${r.profile.category}/${r.profile.slug}` : `/niveles/${r.level}/recorridos/${r.id}`);
    }
  });
  it('variantes e integrales son registros distintos y La Pita no se clasifica', () => {
    const z = levelRoutes.filter((r) => r.name.includes('Zarzalones'));
    expect(z.map((r) => r.level)).toEqual(['barranquismo-iniciacion', 'barranquismo-avanzado', 'barranquismo-avanzado']);
    expect(z.filter((r) => r.profile)).toHaveLength(1);
    expect(levelRoutes.some((r) => r.name.includes('La Pita'))).toBe(false);
  });
  it('omite duración o edad cuando discrepan con la ficha pública', () => {
    const chorro = findLevelRoute('ferratas-intermedio', 'el-chorro')!;
    expect(shownDuration(chorro)).toBeNull();
    expect(shownAge(chorro)).toBeNull();
    expect(shownAge(findLevelRoute('ferratas-iniciacion', 'benaojan-infantil')!)).toBe(8);
  });
});
