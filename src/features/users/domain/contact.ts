import { z } from "zod";
import { parsePhone } from "./phone";

export const contactFields = {
  fullName: z
    .string()
    .trim()
    .max(120, "El nombre es demasiado largo.")
    .regex(/\S+\s+\S+/, "Ingresa tu nombre y apellido completos."),
  phone: z.string().transform((value, context) => {
    const phone = parsePhone(value);
    if (phone) return phone.e164;
    context.addIssue({
      code: "custom",
      message: "Ese número no es válido. Revisa el código de área y los dígitos.",
    });
    return z.NEVER;
  }),
};

export const contactSchema = z.object(contactFields);
