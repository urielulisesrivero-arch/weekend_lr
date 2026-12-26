"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { codeSchema } from "../domain/confirmation";
import { homePath, readNextPath } from "../domain/next-path";
import { registerErrorMessage } from "../domain/register-error";
import { registrationSchema } from "../domain/registration";

export type AuthState = FormState & {
  /** The address to confirm now, with the code that it got. */
  confirmEmail?: string;
  /** The last address that got a code. Kept while the person corrects their data. */
  codeSentTo?: string;
};

export async function register({ codeSentTo }: AuthState, formData: FormData): Promise<AuthState> {
  const fields = readFields(formData, [
    "fullName",
    "phone",
    "email",
    "birthDate",
    "password",
    "acceptsNews",
  ]);
  // The password is never sent back to the page.
  const values = { ...fields, password: "" };
  const parsed = registrationSchema.safeParse(fields);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values, codeSentTo };
  }

  const { fullName, phone, email, birthDate, password } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        phone,
        birth_date: birthDate,
        accepts_news: fields.acceptsNews === "on",
      },
    },
  });
  if (error) {
    const tooSoon = error.code === "over_email_send_rate_limit";
    // They came back to check the email, and it was right. The code that they have still works.
    if (tooSoon && codeSentTo === email) return { confirmEmail: email, codeSentTo, values };
    // The reason, such as a wrong SMTP key, is in the Auth logs of Supabase.
    console.error("Could not register", error.status, error.code);
    return { message: registerErrorMessage(error.code), values, codeSentTo };
  }
  if (!data.session) return { confirmEmail: email, codeSentTo: email, values };
  redirect(readNextPath(formData.get("next")) ?? "/profile");
}

type Confirmation = { email: string; next?: string; registration?: FormData };

/** Confirms the account with the code of the email, and signs the person in. */
export async function confirmAccount(
  { email, next, registration }: Confirmation,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const code = codeSchema.safeParse(readFields(formData, ["code"]).code);
  if (!code.success) return { errors: { code: z.flattenError(code.error).formErrors } };
  const registered =
    registration &&
    registrationSchema.safeParse(
      readFields(registration, ["fullName", "phone", "email", "birthDate", "password"]),
    );
  if (registered && (!registered.success || registered.data.email !== email)) {
    return { message: "No pudimos confirmar tu cuenta. Intenta de nuevo." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code.data, type: "email" });
  if (error) {
    if (error.code === "otp_expired") {
      return { message: "El código no es correcto o ya venció. Revísalo o pide otro." };
    }
    return {
      message:
        error.status === 429
          ? "Hubo muchos intentos. Espera unos minutos y prueba de nuevo."
          : "No pudimos confirmar tu cuenta. Intenta de nuevo.",
    };
  }

  if (registered) {
    // Supabase keeps the data of the first time that someone registered this email without
    // confirming it, and that may have been another person. Only the owner of the email has the
    // code, so what they wrote replaces it, starting with the password.
    const { fullName, phone, password } = registered.data;
    if (!(await savePassword(supabase, password))) {
      // It removes the session from this browser even if Supabase does not answer.
      await supabase.auth.signOut({ scope: "local" });
      return {
        message:
          "Confirmamos tu correo, pero no pudimos guardar tu contraseña. Comunícate con la barbería.",
      };
    }
    // If one of these fails, the person can still correct it in their profile.
    await Promise.all([
      supabase.rpc("update_own_contact", { p_full_name: fullName, p_phone: phone }),
      supabase.rpc("set_own_news", { p_accept: registration.get("acceptsNews") === "on" }),
    ]);
  }
  redirect(readNextPath(next) ?? "/profile");
}

/** Tries twice, because the code cannot be used again. */
async function savePassword(supabase: Awaited<ReturnType<typeof createClient>>, password: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await supabase.auth.updateUser({ password });
    if (!error || error.code === "same_password") return true;
  }
  return false;
}

export async function sendCode(email: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });
  if (error && error.status !== 429) {
    console.error("Could not send another code", error.status, error.code);
    return { message: "No pudimos enviar el código. Intenta de nuevo." };
  }
  // Supabase only asks to wait when the account is not confirmed. Both answers get the same message,
  // so nobody can find out who is a customer.
  return {
    success: true,
    message: "Si pasó un minuto desde el anterior, te enviamos otro código. Usa el último.",
  };
}

export async function login(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password } = readFields(formData, ["email", "password"]);
  const values = { email };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    // Supabase only says this when the password is correct.
    if (error.code === "email_not_confirmed") return { confirmEmail: email.trim(), values };
    return { message: "El correo o la contraseña no son correctos.", values };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) {
    await supabase.auth.signOut({ scope: "local" });
    return { message: "No pudimos iniciar sesión. Intenta de nuevo.", values };
  }
  if (!profile?.active) {
    await supabase.auth.signOut();
    return { message: "Tu cuenta está dada de baja. Comunícate con la barbería.", values };
  }
  redirect(readNextPath(formData.get("next")) ?? homePath(profile.role));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
