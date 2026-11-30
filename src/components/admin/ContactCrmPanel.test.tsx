import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ContactCrmPanel, type CrmContact } from "./ContactCrmPanel";

const api = vi.hoisted(() => ({ from: vi.fn(), getUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: api.from, auth: { getUser: api.getUser } },
}));
vi.mock('@/components/admin/contact/ConfirmedCustomerData', () => ({
  ConfirmedCustomerData: ({ onUse }: { onUse: (fields: { nombre: string; phone: string }) => void }) => <button onClick={() => onUse({ nombre: 'Silvia Ruiz López', phone: '611222333' })}>Usar nombre y teléfono confirmados</button>,
}));

const savedContact = (): CrmContact => ({
  id: "contact-fixture",
  nombre: "Silvia Ruiz",
  contacto: "silvia@example.test",
  interes: "Escalada",
  email: "silvia@example.test",
  phone: "+34600111222",
  pipeline_stage: "nuevo",
  tags: [],
});

beforeEach(() => {
  vi.resetAllMocks();
  api.getUser.mockResolvedValue({ data: { user: { id: "admin-fixture" } }, error: null });
});
afterEach(cleanup);

it("logging a communication keeps classification edits that are not saved yet", async () => {
  const insert = vi.fn().mockResolvedValue({ data: null, error: null });
  api.from.mockImplementation((table: string) => (table === "contact_events" ? { insert } : {}));
  const onSaved = vi.fn();
  const contact = savedContact();
  const { rerender } = render(<ContactCrmPanel contact={contact} onSaved={onSaved} />);

  fireEvent.change(screen.getByLabelText("Fechas deseadas"), { target: { value: "junio" } });
  fireEvent.change(screen.getByLabelText("Nombre y apellidos"), { target: { value: "Silvia Ruiz López" } });
  fireEvent.change(screen.getByLabelText("Resumen"), { target: { value: "Llamada de bienvenida" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(insert).toHaveBeenCalledTimes(1);

  // loadData() re-fetches the row: same saved values, but a new object identity.
  rerender(<ContactCrmPanel contact={{ ...contact }} onSaved={onSaved} />);

  expect(screen.getByLabelText("Fechas deseadas")).toHaveValue("junio");
  expect(screen.getByLabelText("Nombre y apellidos")).toHaveValue("Silvia Ruiz López");
});

it("saving the classification writes exactly what the admin typed", async () => {
  const update = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ data: null, error: null }) });
  api.from.mockImplementation(() => ({ update }));
  render(<ContactCrmPanel contact={savedContact()} onSaved={vi.fn()} />);

  fireEvent.change(screen.getByLabelText("Fechas deseadas"), { target: { value: "junio" } });
  fireEvent.change(screen.getByLabelText("Personas"), { target: { value: "8" } });
  fireEvent.click(screen.getByRole("button", { name: /Guardar datos/ }));

  await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  expect(update.mock.calls[0][0]).toMatchObject({ desired_dates: "junio", participants: 8 });
});

it("editing personal data updates the same unique contact instead of creating another", async () => {
  const eq = vi.fn().mockResolvedValue({ data: null, error: null });
  const update = vi.fn().mockReturnValue({ eq });
  api.from.mockImplementation(() => ({ update }));
  render(<ContactCrmPanel contact={savedContact()} onSaved={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Nombre y apellidos'), { target: { value: 'Silvia Ruiz López' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'silvia.nuevo@example.test' } });
  fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '611222333' } });
  fireEvent.click(screen.getByRole('button', { name: /Guardar datos/ }));
  await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  expect(update.mock.calls[0][0]).toMatchObject({ nombre: 'Silvia Ruiz López', email: 'silvia.nuevo@example.test', phone: '611222333', contacto: 'silvia.nuevo@example.test' });
  expect(eq).toHaveBeenCalledWith('id', 'contact-fixture');
});

it.each([
  { contacto: 'silvia@example.test', email: '', phone: null, expected: { email: 'silvia@example.test', phone: null } },
  { contacto: '+34600111222', email: null, phone: ' ', expected: { email: null, phone: '+34600111222' } },
])('saves historical contact data into empty personal fields without creating another client', async ({ contacto, email, phone, expected }) => {
  const eq = vi.fn().mockResolvedValue({ data: null, error: null });
  const update = vi.fn().mockReturnValue({ eq });
  api.from.mockImplementation(() => ({ update }));
  render(<ContactCrmPanel contact={{ ...savedContact(), contacto, email, phone }} onSaved={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /Guardar datos/ }));
  await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  expect(update.mock.calls[0][0]).toMatchObject(expected);
  expect(eq).toHaveBeenCalledWith('id', 'contact-fixture');
});

it('importing confirmed identity preserves other unsaved personal and activity fields until the existing save', async () => {
  const eq = vi.fn().mockResolvedValue({ data: null, error: null });
  const update = vi.fn().mockReturnValue({ eq });
  api.from.mockImplementation(() => ({ update }));
  render(<ContactCrmPanel contact={savedContact()} onSaved={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'silvia.nuevo@example.test' } });
  fireEvent.change(screen.getByLabelText('Fechas deseadas'), { target: { value: 'junio' } });
  fireEvent.click(screen.getByRole('button', { name: 'Usar nombre y teléfono confirmados' }));
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Guardar datos/ }));
  await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  expect(update.mock.calls[0][0]).toMatchObject({ nombre: 'Silvia Ruiz López', phone: '611222333', email: 'silvia.nuevo@example.test', desired_dates: 'junio' });
  expect(eq).toHaveBeenCalledWith('id', 'contact-fixture');
});
