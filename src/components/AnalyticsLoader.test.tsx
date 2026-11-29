import { StrictMode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsLoader } from './AnalyticsLoader';

const state = vi.hoisted(() => ({ analytics: false }));
vi.mock('@/context/CookieConsentContext', () => ({
  useCookieConsent: () => ({ consent: { analytics: state.analytics } }),
}));

const scripts = () => document.querySelectorAll('script[src*="googletagmanager.com/gtag"]');

beforeEach(() => { state.analytics = false; });
afterEach(() => {
  cleanup();
  document.head.querySelectorAll('script').forEach((script) => script.remove());
});

describe('AnalyticsLoader consent and single loading', () => {
  it('does not load analytics before consent or when analytics is rejected', () => {
    const view = render(<AnalyticsLoader />);
    expect(scripts()).toHaveLength(0);
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
    view.rerender(<AnalyticsLoader />);
    expect(scripts()).toHaveLength(0);
  });

  it('loads the requested measurement ID only after analytics acceptance', () => {
    const view = render(<AnalyticsLoader />);
    expect(scripts()).toHaveLength(0);
    state.analytics = true;
    view.rerender(<AnalyticsLoader />);
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0].getAttribute('src')).toBe('https://www.googletagmanager.com/gtag/js?id=G-N1GZBVDH6D');
    expect(document.head.querySelector('script:not([src])')?.textContent).toContain("gtag('config', 'G-N1GZBVDH6D'");
  });

  it('does not duplicate loading with StrictMode, rerenders, remounts or repeated acceptance', () => {
    state.analytics = true;
    const view = render(<StrictMode><AnalyticsLoader /></StrictMode>);
    view.rerender(<StrictMode><AnalyticsLoader /></StrictMode>);
    state.analytics = false;
    view.rerender(<StrictMode><AnalyticsLoader /></StrictMode>);
    state.analytics = true;
    view.rerender(<StrictMode><AnalyticsLoader /></StrictMode>);
    view.unmount();
    render(<StrictMode><AnalyticsLoader /></StrictMode>);
    expect(scripts()).toHaveLength(1);
    expect(document.head.querySelectorAll('script:not([src])')).toHaveLength(1);
  });
});