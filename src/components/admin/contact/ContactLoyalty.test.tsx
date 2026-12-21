import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactLoyalty } from "./ContactLoyalty";

const api = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), invoke: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: api.rpc, from: api.from, functions: { invoke: api.invoke } } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: api.toast }) }));

const summary = { bookingId: "b1", environment: "sandbox", currency: "eur", grossCents: 9000, discountCents: 0, discountPercent: 0, totalCents: 9000, paidCents: 9000, balanceCents: 0, unitCents: 9000, depositCents: null, participants: 1, priceSource: "ficha", priceReliable: true, economicState: "liquidada", reviewRequired: false, bookingStatus: "confirmada" } as const;
const eligible = { id: "b1", activity: "Barranco familiar", date: "2020-01-10", status: "confirmada", summary, state: "elegible", reason: null, attendanceConfirmedAt: null, creditEntryId: null, creditReversed: false, creditInvalid: false, canConfirm: true, canReconcile: false, canReverse: false };
const target = { ...eligible, id: "target", activity: "Próxima ferrata", date: "2099-12-20", state: "pendiente", canConfirm: false, summary: { ...summary, paidCents: 0, balanceCents: 9000, economicState: "sin_pago" } };
const data = { ok: true, linked: true, profileVerified: true, balance: 30, environment: "sandbox", entries: [], bookings: [eligible, target] };

beforeEach(() => {
  vi.resetAllMocks();
  api.rpc.mockImplementation(async (name: string) => {
    if (name === "admin_get_contact_loyalty") return { data, error: null };
    if (name === "admin_confirm_loyalty_attendance") return { data: { ok: true, status: "acreditado" }, error: null };
    if (name === "admin_reconcile_loyalty_credit") return { data: { ok: true, status: "acreditado" }, error: null };
    if (name === "admin_redeem_loyalty") return { data: { ok: true, balance: 0 }, error: null };
    return { data: { ok: true }, error: null };
  });
});
afterEach(cleanup);

describe("Contactos · Fidelización", () => {
  it("exige asistencia e incidencias explícitas y cierra 10 puntos una vez", async () => {
    render(<ContactLoyalty contactId="contact-a" environment="sandbox" />);
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar asistencia" }));
    const submit = screen.getByRole("button", { name: "Cerrar asistencia" });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/Confirmo expresamente/));
    fireEvent.click(screen.getByLabelText(/He revisado el cierre/));
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("admin_confirm_loyalty_attendance", { _booking_id: "b1", _environment: "sandbox", _attended: true, _incidents_reviewed: true }));
    expect(api.invoke).not.toHaveBeenCalled();
    expect(api.from).not.toHaveBeenCalled();
  });

  it("concilia una asistencia pendiente sin invocar cobros", async () => {
    api.rpc.mockImplementation(async (name: string) => name === "admin_get_contact_loyalty" ? { data: { ...data, balance: 10, bookings: [{ ...eligible, state: "pendiente", reason: null, attendanceConfirmedAt: "2020-01-10", canConfirm: false, canReconcile: true }] }, error: null } : { data: { ok: true, status: "acreditado" }, error: null });
    render(<ContactLoyalty contactId="contact-a" environment="sandbox" />);
    fireEvent.click(await screen.findByRole("button", { name: "Conciliar y acreditar" }));
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("admin_reconcile_loyalty_credit", { _booking_id: "b1", _environment: "sandbox" }));
    expect(api.invoke).not.toHaveBeenCalled();
  });

  it("registra ajustes motivados con clave de reintento y anulaciones documentadas", async () => {
    api.rpc.mockImplementation(async (name: string) => name === "admin_get_contact_loyalty" ? { data: { ...data, bookings: [{ ...eligible, state: "acreditada", canConfirm: false, canReverse: true, creditEntryId: "credit-1", attendanceConfirmedAt: "2020-01-10" }] }, error: null } : { data: { ok: true }, error: null });
    render(<ContactLoyalty contactId="contact-a" environment="sandbox" />);
    fireEvent.click(await screen.findByRole("button", { name: "Ajuste o corrección" }));
    fireEvent.change(screen.getByLabelText("Puntos (negativo para descontar)"), { target: { value: "-5" } });
    fireEvent.change(screen.getByLabelText("Motivo documentado"), { target: { value: "Corrección comprobada del cierre" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("admin_adjust_loyalty", expect.objectContaining({ _contact_id: "contact-a", _points: -5, _environment: "sandbox", _operation_key: expect.any(String) })));
    fireEvent.click(await screen.findByRole("button", { name: "Anular abono" }));
    fireEvent.change(screen.getByLabelText("Documentación del motivo"), { target: { value: "Cierre confirmado por error" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Anular abono" }));
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("admin_reverse_loyalty_credit", { _credit_entry_id: "credit-1", _reason_code: "correccion", _reason: "Cierre confirmado por error", _total_refund_confirmed: false }));
    expect(api.invoke).not.toHaveBeenCalled();
  });

  it("bloquea saldo insuficiente y exige beneficio, margen y otra reserva para canjear", async () => {
    const { rerender } = render(<ContactLoyalty contactId="contact-a" environment="sandbox" />);
    api.rpc.mockImplementation(async (name: string) => name === "admin_get_contact_loyalty" ? { data: { ...data, balance: 20 }, error: null } : { data: { ok: true }, error: null });
    rerender(<ContactLoyalty key="low" contactId="contact-a" environment="sandbox" />);
    expect(await screen.findByRole("button", { name: "Registrar canje" })).toBeDisabled();
    cleanup();
    api.rpc.mockImplementation(async (name: string) => name === "admin_get_contact_loyalty" ? { data, error: null } : { data: { ok: true, balance: 0 }, error: null });
    render(<ContactLoyalty contactId="contact-a" environment="sandbox" />);
    fireEvent.click(await screen.findByRole("button", { name: "Registrar canje" }));
    const submit = screen.getByRole("button", { name: "Confirmar canje" });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Cómo se concedió el beneficio"), { target: { value: "Beneficio aplicado personalmente" } });
    fireEvent.click(screen.getByLabelText(/ya he concedido/));
    fireEvent.click(screen.getByLabelText(/He comprobado el margen/));
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("admin_redeem_loyalty", expect.objectContaining({ _contact_id: "contact-a", _booking_id: "target", _environment: "sandbox", _benefit_granted: true, _margin_no_stack_confirmed: true })));
    expect(api.invoke).not.toHaveBeenCalled();
  });
});
