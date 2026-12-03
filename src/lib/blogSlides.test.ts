import { describe, it, expect } from 'vitest';
import { splitBlogSlides } from './blogSlides';

describe('splitBlogSlides', () => {
  it('creates an intro slide plus one slide per ## section', () => {
    const s = splitBlogSlides('Intro texto\n\n## Uno\nA\n### Sub\nB\n## Dos\nC');
    expect(s.map((x) => x.title)).toEqual([null, 'Uno', 'Dos']);
    expect(s[1].body).toContain('### Sub');
  });
  it('skips an empty intro and lifts the first image of a section', () => {
    const s = splitBlogSlides('## Uno\n![Cueva](/images/a.webp)\nTexto\n![Otra](/images/b.webp)');
    expect(s).toHaveLength(1);
    expect(s[0].image).toEqual({ src: '/images/a.webp', alt: 'Cueva' });
    expect(s[0].body).toContain('/images/b.webp');
  });
});
