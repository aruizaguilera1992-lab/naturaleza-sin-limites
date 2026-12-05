import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { BlogPresentation } from './BlogPresentation';
import { BlogArticleContent } from './BlogArticleContent';
import { blogPosts } from '@/data/blogPosts';

vi.mock('@/context/CookieConsentContext', () => ({
  useCookieConsent: () => ({ consent: { marketing: true }, openPreferences: vi.fn() }),
}));

afterEach(cleanup);

const post = {
  ...blogPosts[0],
  content: '## Vídeos\n![Chorros](/images/youtube/Q6xfrWBmpc0.jpg)\n![Rasca](/images/youtube/48XZMU7Hwtw.jpg)\n## Siguiente\nTexto de la siguiente sección.',
};
const frames = () => document.querySelectorAll('iframe[src*="youtube-nocookie.com/embed/"]');

describe('Blog slide video lifecycle', () => {
  it.each(['arrow', 'keyboard', 'dot', 'swipe'])('stops both featured and inline videos via %s and does not restart on return', (navigation) => {
    render(<MemoryRouter><BlogPresentation post={post} preview /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Empezar' }));
    const slide = screen.getByRole('group', { name: /2 de 4:/ });
    const playButtons = within(slide).getAllByRole('button', { name: /^Reproducir / });
    expect(playButtons).toHaveLength(2);
    playButtons.forEach((button) => fireEvent.click(button));
    expect(frames()).toHaveLength(2);

    if (navigation === 'arrow') fireEvent.click(screen.getByRole('button', { name: 'Diapositiva siguiente' }));
    if (navigation === 'keyboard') fireEvent.keyDown(window, { key: 'ArrowRight' });
    if (navigation === 'dot') fireEvent.click(screen.getByRole('button', { name: /Ir a la diapositiva 3:/ }));
    if (navigation === 'swipe') {
      const container = slide.parentElement;
      if (!container) throw new Error('Missing slide container');
      fireEvent.touchStart(container, { touches: [{ clientX: 200 }] });
      fireEvent.touchEnd(container, { changedTouches: [{ clientX: 50 }] });
    }
    expect(frames()).toHaveLength(0);
    expect(document.body.textContent).toContain('Texto de la siguiente sección.');
    fireEvent.click(screen.getByRole('button', { name: 'Diapositiva anterior' }));
    expect(frames()).toHaveLength(0);
    fireEvent.click(within(screen.getByRole('group', { name: /2 de 4:/ })).getAllByRole('button', { name: /^Reproducir / })[0]);
    expect(frames()).toHaveLength(1);
  });

  it('keeps normal text-mode playback available without a slide visibility prop', () => {
    render(<BlogArticleContent post={post} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Reproducir / })[0]);
    expect(frames()).toHaveLength(1);
  });
});