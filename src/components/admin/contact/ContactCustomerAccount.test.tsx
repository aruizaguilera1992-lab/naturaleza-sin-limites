import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ContactCustomerAccount } from "./ContactCustomerAccount";

const rpc = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

beforeEach(() => { vi.resetAllMocks(); vi.spyOn(window, "confirm").mockReturnValue(true); });
afterEach(cleanup);

it("permite denegar sin vincular y muestra una advertencia para contactos sin email", async () => {
  rpc.mockImplementation(async (name: string) => {
    if (name === "admin_get_contact_customer_account") return { data: { ok: true, linked: null, latest: null, paymentRequests: [], pendingRequests: [{ requestId: "request-a", userId: "user-a", email: "a.local", requestedName: "Titular A", requestedPhone: null, createdAt: "2026-12-14T12:00:00Z" }] }, error: null };
    return { data: { ok: true, status: "denegada" }, error: null };
  });
  render(<ContactCustomerAccount contactId="contact-a" contactHasEmail={false} contactName="Contacto destino" contactEmail={null} contactPhone="+34 600 000 001" />);
  expect(await screen.findByText(/Este contacto no tiene email/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Denegar" }));
  await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_decide_customer_link", { _request_id: "request-a", _contact_id: "contact-a", _approve: false }));
  expect(rpc).not.toHaveBeenCalledWith("admin_decide_customer_link", expect.objectContaining({ _approve: true }));
});

it("exige confirmar la identidad mostrando destino y solicitante antes de aprobar", async () => {
  rpc.mockImplementation(async (name: string) => {
    if (name === "admin_get_contact_customer_account") return { data: { ok: true, linked: null, latest: null, paymentRequests: [], pendingRequests: [{ requestId: "request-a", userId: "user-a", email: "a.local", requestedName: "Titular A", requestedPhone: "+34 600 000 002", createdAt: "2026-12-14T12:00:00Z" }] }, error: null };
    return { data: { ok: true, status: "vinculada" }, error: null };
  });
  render(<ContactCustomerAccount contactId="contact-a" contactHasEmail contactName="Contacto destino" contactEmail="destino.local" contactPhone="+34 600 000 001" />);
  fireEvent.click(await screen.findByRole("button", { name: "Revisar identidad y vincular" }));
  expect(await screen.findByRole("dialog")).toHaveTextContent("Contacto destino");
  expect(screen.getByRole("dialog")).toHaveTextContent("destino.local");
  expect(screen.getByRole("dialog")).toHaveTextContent("Titular A");
  expect(screen.getByRole("dialog")).toHaveTextContent("a.local");
  const approve = screen.getByRole("button", { name: "Confirmar identidad y vincular" });
  expect(approve).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(approve);
  await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_decide_customer_link", { _request_id: "request-a", _contact_id: "contact-a", _approve: true }));
});

it("desvincula revocando acceso sin tocar históricos", async () => {
  rpc.mockImplementation(async (name: string) => {
    if (name === "admin_get_contact_customer_account") return { data: { ok: true, linked: { linkId: "link-a", linkedAt: "2026-12-14T12:00:00Z", email: "a.local", fullName: "Titular A", phone: null, interests: [] }, latest: { status: "vinculada", createdAt: "2026-12-14T12:00:00Z", decidedAt: null }, pendingRequests: [], paymentRequests: [] }, error: null };
    return { data: { ok: true }, error: null };
  });
  render(<ContactCustomerAccount contactId="contact-a" contactHasEmail contactName="Contacto destino" contactEmail="destino.local" contactPhone="+34 600 000 001" />);
  fireEvent.click(await screen.findByRole("button", { name: "Desvincular y revocar acceso" }));
  await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_revoke_customer_link", { _link_id: "link-a" }));
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("No se borrarán reservas, notas ni históricos"));
});
