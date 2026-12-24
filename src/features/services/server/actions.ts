"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { serviceSchema } from "../domain/service";

// Row-level security lets only admins change services.

/** Adds a service, or updates it when there is an id. */
export async function saveService(
  id: string | null,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["name", "price", "points"]);
  const parsed = serviceSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const { name, price, points } = parsed.data;
  const row = { name, price_cents: price, points };
  const supabase = await createClient();
  const table = supabase.from("services");
  const { data, error } = await (id ? table.update(row).eq("id", id) : table.insert(row)).select(
    "id",
  );
  if (error || data.length === 0) {
    return { message: "No pudimos guardar el servicio. Intenta de nuevo.", values };
  }
  revalidatePath("/admin/services");
  return {
    success: true,
    message: id ? "Guardamos los cambios." : `Agregamos el servicio ${name}.`,
  };
}

export async function setServiceActive(id: string, active: boolean) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .update({ active })
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) {
    throw new Error("Could not change the service", { cause: error });
  }
  revalidatePath("/admin/services");
}
