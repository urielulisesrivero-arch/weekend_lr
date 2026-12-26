import { z } from "zod";
import { birthDateSchema } from "@/features/users/domain/birth-date";
import { contactFields } from "@/features/users/domain/contact";
import { emailSchema } from "./email";
import { passwordSchema } from "./password";

export const registrationSchema = z.object({
  ...contactFields,
  email: emailSchema,
  birthDate: birthDateSchema,
  password: passwordSchema,
});
