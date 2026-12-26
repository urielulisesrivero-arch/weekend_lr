"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { homePath, readNextPath } from "../domain/next-path";
import { registrationSchema } from "../domain/registration";

export async function register(_previous: FormState, formData: FormData): Promise<FormState> {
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
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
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
    return {
      message: "No pudimos crear la cuenta. Si ya tienes una, inicia sesión.",
      values,
    };
  }
  if (!data.session) {
    return {
      success: true,
      message: "Te enviamos un correo para confirmar tu cuenta. Después, inicia sesión.",
    };
  }
  redirect(readNextPath(formData.get("next")) ?? "/profile");
}

export async function login(_previous: FormState, formData: FormData): Promise<FormState> {
  const { email, password } = readFields(formData, ["email", "password"]);
  const values = { email };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    const message =
      error.code === "email_not_confirmed"
        ? "Primero confirma tu cuenta desde el correo que te enviamos."
        : "El correo o la contraseña no son correctos.";
    return { message, values };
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
