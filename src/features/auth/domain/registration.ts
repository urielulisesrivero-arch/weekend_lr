import { z } from "zod";
import { birthDateSchema } from "@/features/users/domain/birth-date";
import { contactFields } from "@/features/users/domain/contact";
import { isFromEmail } from "./common-password";
import { emailSchema } from "./email";
import { PASSWORD_FROM_EMAIL, passwordSchema } from "./password";

export const registrationSchema = z
  .object({
    ...contactFields,
    email: emailSchema,
    birthDate: birthDateSchema,
    password: passwordSchema,
  })
  .refine(({ email, password }) => !isFromEmail(password, email), {
    path: ["password"],
    message: PASSWORD_FROM_EMAIL,
  });
