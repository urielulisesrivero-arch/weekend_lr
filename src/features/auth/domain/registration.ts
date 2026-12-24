import { z } from "zod";
import { birthDateSchema } from "@/features/users/domain/birth-date";
import { contactFields } from "@/features/users/domain/contact";

export const registrationSchema = z.object({
  ...contactFields,
  email: z.string().trim().toLowerCase().pipe(z.email("Ingresa un correo electrónico válido.")),
  birthDate: birthDateSchema,
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(72, "La contraseña es demasiado larga."),
});
