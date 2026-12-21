import { describe, expect, it } from 'vitest';
import { isEnglishPath, languagePages, languagePair } from './languages';

describe('published language alternatives', () => {
  it.each(languagePages)('pairs $es with $en in both directions', (page) => {
    expect(languagePair(page.es)).toBe(page);
    expect(languagePair(`${page.en}/?interes=espeleologia`)).toBe(page);
  });
  it('never advertises an English version of a page outside this phase', () => {
    for (const path of ['/blog', '/calendario', '/admin', '/en/unknown', '/privacidad']) {
      expect(languagePair(path)).toBeUndefined();
    }
  });
  it('detects the English route segment, not similar Spanish paths', () => {
    expect(isEnglishPath('/en')).toBe(true);
    expect(isEnglishPath('/en/contact')).toBe(true);
    expect(isEnglishPath('/entrenamiento')).toBe(false);
  });
});