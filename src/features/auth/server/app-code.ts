import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/shared/lib/supabase/server";
import { withNext } from "../domain/next-path";
import { TOO_MANY_ATTEMPTS } from "../domain/register-error";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Whether Supabase closed the session before its token expired, for example because the admin lost
 * their phone, or did the second step in another browser. If so, it also leaves this browser.
 */
export async function closeEndedSession() {
  const supabase = await createClient();
  const { error } = await supabase.auth.getUser();
  if (!isAuthSessionMissingError(error)) return false;
  await supabase.auth.signOut({ scope: "local" });
  return true;
}

/** The authenticator apps of the person: the one that works, and those they did not finish adding. */
export async function readApps(supabase: Supabase, next: string | undefined) {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (isAuthSessionMissingError(error)) redirect(withNext("/second-step/expired", next));
  if (error) throw new Error("Could not load the authenticator apps", { cause: error });
  const [ready] = data.totp;
  const pending = data.all.filter((app) => app.factor_type === "totp" && app.status !== "verified");
  return { ready, pending };
}

/**
 * Does the second step with the code of the app. The first code also finishes adding the app.
 * Returns what went wrong, if anything.
 */
export async function checkAppCode(supabase: Supabase, code: string, next: string | undefined) {
  const { ready, pending } = await readApps(supabase, next);
  const app = ready ?? pending[0];
  // Supabase removes the apps that nobody finished adding in 5 minutes.
  if (!app) return "Pasó demasiado tiempo. Muestra otro código QR y escanéalo de nuevo.";

  const verify = () => supabase.auth.mfa.challengeAndVerify({ factorId: app.id, code });
  let { error } = await verify();
  // It takes two requests from the same address, and the ones of the server can change.
  if (error?.code === "mfa_ip_address_mismatch") ({ error } = await verify());
  if (!error) return undefined;
  if (error.code === "mfa_verification_failed") {
    return "El código no es correcto. Escribe el que la aplicación muestra ahora. Si se repite, revisa que tu celular tenga la hora automática.";
  }
  if (error.status === 429) return TOO_MANY_ATTEMPTS;
  console.error("Could not check the code of the app", error.status, error.code);
  return "No pudimos revisar el código. Intenta de nuevo.";
}
