import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ContactFormSection } from './ContactFormSection';
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn().mockResolvedValue({ error: null }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/components/customer/AccountInvitation', () => ({ AccountInvitation: () => null }));
vi.mock('framer-motion', () => ({ motion: { div: ({ children, initial, animate, transition, whileInView, viewport, ...props }: any) => <div {...props}>{children}</div> } }));

describe('English contact enquiry', () => {
  it('retains the selected activity and level without taking a payment', async () => {
    render(<MemoryRouter initialEntries={['/en/contact?interes=vias-ferratas&nivel=ferratas-iniciacion']}><ContactFormSection language="en" /></MemoryRouter>);
    expect(screen.getByRole('radio', { name: 'Via ferrata' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('textbox', { name: 'Message (optional)' })).toHaveValue("I'm interested in beginner via ferrata.");
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Test Visitor' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'visitor@example.com' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Phone' }), { target: { value: '+44 7700 900123' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send enquiry' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('submit-request', { body: {
      type: 'contact', nombre: 'Test Visitor', email: 'visitor@example.com', phone: '+44 7700 900123',
      interes: 'Via ferrata', personas: null, mensaje: "I'm interested in beginner via ferrata.", rgpd: true,
    } }));
    expect(await screen.findByRole('heading', { name: 'Thank you for your message!' })).toBeVisible();
  });
});
