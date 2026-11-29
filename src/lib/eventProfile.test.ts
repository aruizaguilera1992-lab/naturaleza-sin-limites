import { describe, expect, it } from "vitest";
import { profileForEvent } from "./eventProfile";

describe("profileForEvent", () => {
  it("una actividad nueva con precio en la salida es reservable con ese precio", () => {
    const p = profileForEvent({ category: "barranquismo", slug: "nuevo-x", title: "Barranco Nuevo", price_cents: 4500 });
    expect(p?.name).toBe("Barranco Nuevo");
    expect(p?.priceValue).toBe(45);
  });
  it("una actividad nueva sin precio en la salida no es reservable", () => {
    expect(profileForEvent({ category: "barranquismo", slug: "nuevo-x", title: "X", price_cents: null })).toBeUndefined();
  });
  it("los productos fijos conservan su ficha", () => {
    expect(profileForEvent({ category: "barranquismo", slug: "guadalmina", price_cents: 9900 })?.name).toBe("Río Guadalmina");
  });
});
