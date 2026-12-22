import { z } from "zod";
import { contactFields } from "@/features/users/domain/contact";

const today = () => new Date().toISOString().slice(0, 10);

export const registrationSchema = z.object({
  ...contactFields,
  email: z.string().trim().toLowerCase().pipe(z.email("Ingresa un correo electrónico válido.")),
  birthDate: z.iso
    .date({ error: "Ingresa tu fecha de nacimiento.", abort: true })
    .refine((date) => date >= "1900-01-01" && date <= today(), "Revisa tu fecha de nacimiento."),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(72, "La contraseña es demasiado larga."),
});
