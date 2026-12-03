import { parseSafeImageMarkdown } from '@/lib/editorial';

export interface BlogSlideSection {
  title: string | null;
  body: string;
  image: { src: string; alt: string } | null;
}

/** Splits article markdown into one slide per `## ` section; text before the first heading becomes an intro slide. The first standalone image of a section is lifted out as its visual. */
export function splitBlogSlides(content: string): BlogSlideSection[] {
  const sections: { title: string | null; lines: string[] }[] = [{ title: null, lines: [] }];
  for (const line of content.trim().split('\n')) {
    const t = line.trim();
    if (t.startsWith('## ')) sections.push({ title: t.slice(3).trim(), lines: [] });
    else sections[sections.length - 1].lines.push(line);
  }
  return sections
    .map(({ title, lines }) => {
      let image: BlogSlideSection['image'] = null;
      const kept = lines.filter((l) => {
        if (image) return true;
        const img = parseSafeImageMarkdown(l.trim());
        if (img) { image = img; return false; }
        return true;
      });
      return { title, body: kept.join('\n').trim(), image };
    })
    .filter((s) => s.title || s.body || s.image);
}
