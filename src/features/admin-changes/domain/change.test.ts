import { expect, it } from "vitest";
import { describeAdminChange, type AdminChange } from "./change";

const change = (values: Partial<AdminChange>): AdminChange => ({
  item: "service",
  action: "changed",
  item_name: "Corte",
  field: null,
  old_value: null,
  new_value: null,
  ...values,
});

it.each<[Partial<AdminChange>, string]>([
  [{ action: "added" }, "Agregó el servicio Corte"],
  [{ action: "deleted" }, "Eliminó el servicio Corte"],
  [
    { field: "price_cents", old_value: "1500000", new_value: "1700000" },
    "Cambió el servicio Corte. Precio: antes $15.000, ahora $17.000",
  ],
  [
    { field: "name", old_value: "Corte", new_value: "Corte y barba" },
    "Cambió el servicio Corte. Nombre: antes Corte, ahora Corte y barba",
  ],
  [{ field: "active", old_value: "true", new_value: "false" }, "Desactivó el servicio Corte"],
  [
    { item: "mission", item_name: "Tres", field: "active", old_value: "false", new_value: "true" },
    "Activó la misión Tres",
  ],
  [
    { item: "mission", item_name: "Tres", field: "period", old_value: "month", new_value: "once" },
    "Cambió la misión Tres. Cada cuánto: antes se renueva cada mes, ahora una sola vez",
  ],
  [
    { item: "mission", item_name: "Tres", field: "goal", old_value: "3", new_value: null },
    "Cambió la misión Tres. Turnos para cumplirla: antes 3, ahora vacío",
  ],
  [
    {
      item: "reward",
      item_name: "400",
      field: "discount_percent",
      old_value: "20",
      new_value: "25",
    },
    "Cambió el beneficio de 400 puntos. Descuento: antes 20%, ahora 25%",
  ],
])("describes %j", (values, text) => {
  expect(describeAdminChange(change(values))).toBe(text);
});

it("describes the changes of an account with the name that it has now", () => {
  const account = { item: "account", item_name: null } as const;
  const describe = (values: Partial<AdminChange>) =>
    describeAdminChange(change({ ...account, ...values }), "Ana Prueba");
  expect(describe({ field: "active", old_value: "true", new_value: "false" })).toBe(
    "Dio de baja la cuenta de Ana Prueba",
  );
  expect(describe({ field: "active", old_value: "false", new_value: "true" })).toBe(
    "Reactivó la cuenta de Ana Prueba",
  );
  expect(describe({ field: "birth_date", old_value: "2000-05-20", new_value: "1999-01-02" })).toBe(
    "Cambió la cuenta de Ana Prueba. Fecha de nacimiento: antes 20/05/2000, ahora 02/01/1999",
  );
  expect(describe({ action: "deleted" })).toBe("Eliminó una cuenta y sus datos");
});
