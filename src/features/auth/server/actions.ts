"use server";

import type { AuthError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createAnonymousClient } from "@/shared/lib/supabase/anonymous";
import { createClient } from "@/shared/lib/supabase/server";
import { isCommonPassword, isFromEmail } from "../domain/common-password";
import { codeSchema } from "../domain/confirmation";
import { emailSchema } from "../domain/email";
import { homePath, readNextPath } from "../domain/next-path";
import { PASSWORD_FROM_EMAIL, passwordSchema } from "../domain/password";
import { registerErrorMessage, TOO_MANY_ATTEMPTS } from "../domain/register-error";
import { registrationSchema } from "../domain/registration";
import { checkAppCode } from "./app-code";
import { checkCaptcha } from "./captcha";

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

  const refused = await checkCaptcha(formData);
  if (refused) return { message: refused, values, codeSentTo };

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

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Signs in with the code of an email. Returns the id of the person, or what went wrong. */
async function redeemCode(
  supabase: Supabase,
  params: { email: string; token: string; type: "email" | "recovery" },
  failed: string,
): Promise<{ userId: string; message?: undefined } | { message: string }> {
  const { data, error } = await supabase.auth.verifyOtp(params);
  if (data.user) return { userId: data.user.id };
  if (error?.code === "otp_expired") {
    return { message: "El código no es correcto o ya venció. Revísalo o pide otro." };
  }
  return {
    message: error?.status === 429 ? TOO_MANY_ATTEMPTS : failed,
  };
}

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
  const { message } = await redeemCode(
    supabase,
    { email, token: code.data, type: "email" },
    "No pudimos confirmar tu cuenta. Intenta de nuevo.",
  );
  if (message) return { message };

  if (registered) {
    // Supabase keeps the data of the first time that someone registered this email without
    // confirming it, and that may have been another person. Only the owner of the email has the
    // code, so what they wrote replaces it, starting with the password.
    const { fullName, phone, password } = registered.data;
    if (await savePassword(supabase, password)) {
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

/** Tries twice, because the code cannot be used again. Returns why it failed, if it did. */
async function savePassword(supabase: Supabase, password: string) {
  let reason: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await supabase.auth.updateUser({ password });
    if (!error || error.code === "same_password") return undefined;
    reason = error.code ?? "unknown";
  }
  return reason;
}

export async function sendCode(
  email: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const refused = await checkCaptcha(formData);
  if (refused) return { message: refused };
  const { error } = await (await createAnonymousClient()).auth.resend({ type: "signup", email });
  return codeSent(error);
}

/**
 * Supabase only asks to wait when there is an account to write to. Both answers get the same
 * message, so nobody can find out who is a customer.
 */
function codeSent(error: AuthError | null): FormState {
  // This one is about the visitor, and does not depend on the account.
  if (error?.code === "over_request_rate_limit") return { message: TOO_MANY_ATTEMPTS };
  if (error && error.status !== 429) {
    console.error("Could not send a code", error.status, error.code);
    return { message: "No pudimos enviar el código. Intenta de nuevo." };
  }
  return {
    success: true,
    message: "Si pasó un minuto desde el anterior, te enviamos otro código. Usa el último.",
  };
}

export async function sendRecoveryCode(
  email: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const refused = await checkCaptcha(formData);
  if (refused) return { message: refused };
  const { error } = await (await createAnonymousClient()).auth.resetPasswordForEmail(email);
  return codeSent(error);
}

/** The first step to recover the password. The answer is the same if there is no account. */
export async function requestRecovery(
  _previous: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const values = readFields(formData, ["email"]);
  const email = emailSchema.safeParse(values.email);
  if (!email.success) return { errors: { email: z.flattenError(email.error).formErrors }, values };
  const { success, message } = await sendRecoveryCode(email.data, {}, formData);
  return success ? { confirmEmail: email.data, values } : { message, values };
}

const recoverySchema = z.object({ code: codeSchema, password: passwordSchema });

export type RecoveryState = FormState & {
  /** The password is not saved yet, because this account also needs the code of its app. */
  needsAppCode?: boolean;
};

/** Changes the password with the code of the email, and signs the person in. */
export async function changePassword(
  { email, next }: { email: string; next?: string },
  _previous: RecoveryState,
  formData: FormData,
): Promise<RecoveryState> {
  const fields = readFields(formData, ["code", "password"]);
  // Checked before using the code, because it works only once.
  const parsed = recoverySchema.safeParse(fields);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values: { code: fields.code } };
  }

  const { code, password } = parsed.data;
  if (isFromEmail(password, email)) {
    return { errors: { password: [PASSWORD_FROM_EMAIL] }, values: { code: fields.code } };
  }
  const supabase = await createClient();
  const redeemed = await redeemCode(
    supabase,
    { email, token: code, type: "recovery" },
    "No pudimos cambiar tu contraseña. Intenta de nuevo.",
  );
  if (redeemed.message !== undefined) return redeemed;
  const failure = await savePassword(supabase, password);
  // The email alone is not enough to change it.
  if (failure === "insufficient_aal") return { needsAppCode: true };
  return finishRecovery(supabase, redeemed.userId, next, failure);
}

/** Changes the password of an account that also needs the code of its app. */
export async function changePasswordWithApp(
  { password, next }: { password: string; next?: string },
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { code } = readFields(formData, ["code"]);
  const parsed = recoverySchema.safeParse({ code, password });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return { message: RECOVERY_FAILED };
  if (isFromEmail(parsed.data.password, data.claims.email ?? "")) {
    return { message: PASSWORD_FROM_EMAIL };
  }
  const message = await checkAppCode(supabase, parsed.data.code, readNextPath(next));
  if (message) return { message };
  const failure = await savePassword(supabase, parsed.data.password);
  return finishRecovery(supabase, data.claims.sub, next, failure);
}

const RECOVERY_FAILED = "No pudimos cambiar tu contraseña. Pide otro código e intenta de nuevo.";

/** Signs the person in if the new password was saved. */
async function finishRecovery(
  supabase: Supabase,
  userId: string,
  next: string | undefined,
  failure: string | undefined,
): Promise<FormState> {
  if (failure) {
    await supabase.auth.signOut({ scope: "local" });
    return { message: RECOVERY_FAILED };
  }
  // Supabase does it when the password is new, but not if the person chose the one that they had.
  await supabase.auth.signOut({ scope: "others" });
  return { message: `Cambiamos tu contraseña. ${await enter(supabase, userId, next)}` };
}

/**
 * Opens the first page of the person who just signed in. Returns why, if they cannot enter.
 * `easyToGuess` is about the password that they used.
 */
async function enter(supabase: Supabase, userId: string, next: unknown, easyToGuess = false) {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    await supabase.auth.signOut({ scope: "local" });
    return "No pudimos iniciar sesión. Intenta de nuevo.";
  }
  if (!profile?.active) {
    await supabase.auth.signOut();
    return "Tu cuenta está dada de baja. Comunícate con la barbería.";
  }
  // An account from before this rule. Customers can go on with theirs.
  if (easyToGuess && profile.role === "admin") {
    await supabase.auth.signOut({ scope: "local" });
    return "Tu contraseña es fácil de adivinar. Para entrar al panel, elige otra en «Olvidé mi contraseña».";
  }
  redirect(readNextPath(next) ?? homePath(profile.role));
}

export async function login(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password } = readFields(formData, ["email", "password"]);
  const values = { email };
  const refused = await checkCaptcha(formData);
  if (refused) return { message: refused, values };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    // Supabase only says this when the password is correct.
    if (error.code === "email_not_confirmed") return { confirmEmail: email.trim(), values };
    if (error.status === 429) return { message: TOO_MANY_ATTEMPTS, values };
    return { message: "El correo o la contraseña no son correctos.", values };
  }

  const easyToGuess = isCommonPassword(password) || isFromEmail(password, email);
  return {
    message: await enter(supabase, data.user.id, formData.get("next"), easyToGuess),
    values,
  };
}

/** Supabase forgets every session of the person, so no device can renew its own. */
export async function logoutEverywhere(): Promise<FormState> {
  const supabase = await createClient();
  // Without an open session, the sign-out below closes nothing and gives no error.
  const { error: closed } = await supabase.auth.getUser();
  if (closed && [400, 401, 403, 404].includes(closed.status ?? 0)) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?reason=not-closed&next=/profile");
  }
  const error = closed ?? (await supabase.auth.signOut({ scope: "global" })).error;
  if (error) {
    console.error("Could not close the sessions", error.status, error.code);
    return { message: "No pudimos cerrar tus sesiones. Intenta de nuevo." };
  }
  redirect("/login?reason=closed");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
