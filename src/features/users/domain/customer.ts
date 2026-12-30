import { z } from "zod";
import { birthDateSchema } from "./birth-date";
import { contactFields } from "./contact";

/** What is left empty is not known. */
const optional = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess((value) => (value === "" ? null : value), schema.nullable());

/** A customer without an account. The shop may only know their name. */
export const customerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .max(120, "El nombre es demasiado largo.")
    .regex(/\S+\s+\S+/, "Ingresa el nombre y el apellido."),
  phone: optional(contactFields.phone),
  birthDate: optional(birthDateSchema),
});
