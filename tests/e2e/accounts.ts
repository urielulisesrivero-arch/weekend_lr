import { createHmac, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

export function newPerson() {
  const id = randomUUID();
  return {
    fullName: `Ana ${id.slice(0, 8)}`,
    phone: "11 2345-6789",
    email: `ana-${id}@example.com`,
    birthDate: "2000-05-20",
    password: `test-${id}`,
  };
}
export type Person = ReturnType<typeof newPerson> & {
  /** The key of the authenticator app of an admin. */
  appKey?: string;
};

/** Skips row-level security. Needs the secret key of a test project. */
export function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("E2E tests create accounts, so they only run against a local Supabase");
  }
  return createClient(url, process.env.SUPABASE_SECRET_KEY ?? "", {
    auth: { persistSession: false },
  });
}

/** The code that an authenticator app shows now for a key (RFC 6238). */
export function appCode(key: string) {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...key].map((c) => letters.indexOf(c).toString(2).padStart(5, "0")).join("");
  const bytes = (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2));
  const moment = Buffer.alloc(8);
  moment.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", Buffer.from(bytes)).update(moment).digest();
  const number = hash.readUInt32BE(hash.at(-1)! & 0xf) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}

/** Signs in without the browser of the test. */
export const otherDevice = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

/** Adds the authenticator app of an admin without the UI. Returns its key. */
async function addApp({ email, password }: Person) {
  const { auth } = otherDevice();
  const session = await auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  const app = await auth.mfa.enroll({ factorType: "totp" });
  if (app.error) throw app.error;
  const code = appCode(app.data.totp.secret);
  const { error } = await auth.mfa.challengeAndVerify({ factorId: app.data.id, code });
  if (error) throw error;
  return app.data.totp.secret;
}

/** Creates an account without the UI. A new admin did not add their authenticator app yet. */
export async function createAccount(role: "customer" | "admin" | "new admin" = "customer") {
  const supabase = serviceClient();
  const person: Person = newPerson();
  const { data, error } = await supabase.auth.admin.createUser({
    email: person.email,
    password: person.password,
    email_confirm: true,
    user_metadata: {
      full_name: person.fullName,
      phone: "+5491123456789",
      birth_date: person.birthDate,
    },
  });
  if (error) throw error;
  if (role !== "customer") {
    const update = await supabase.from("profiles").update({ role: "admin" }).eq("id", data.user.id);
    if (update.error) throw update.error;
  }
  if (role === "admin") person.appKey = await addApp(person);
  return person;
}

const MAILBOX = "http://127.0.0.1:54324/api/v1";

type AccountEmail = { ID: string; Subject: string; To: { Address: string }[] };

/** The emails that Supabase sent to a person, the newest first. */
export async function accountEmails({ email }: Person): Promise<AccountEmail[]> {
  const query = encodeURIComponent(`to:"${email}"`);
  const { messages } = await (await fetch(`${MAILBOX}/search?query=${query}`)).json();
  // The search also finds addresses that contain this one.
  return messages.filter(({ To }: AccountEmail) => To[0]?.Address === email);
}

/** The code of the last email to confirm an account. Waits until one that is not `previous` arrives. */
export async function readCode(person: Person, previous?: string) {
  let code = "";
  await expect(async () => {
    const [last] = await accountEmails(person);
    expect(last, "the email with the code").toBeDefined();
    const { HTML } = await (await fetch(`${MAILBOX}/message/${last!.ID}`)).json();
    // A link would not work, because Brevo changes it to count the clicks.
    expect(HTML).not.toContain("href");
    code = HTML.match(/>(\d{6})</)?.[1] ?? "";
    expect(code).not.toBe("");
    expect(code).not.toBe(previous);
  }).toPass({ timeout: 10_000 });
  return code;
}

export async function submitCode(page: Page, code: string) {
  await page.getByLabel("Código de 6 números").fill(code);
  await page.getByRole("button", { name: "Confirmar mi cuenta" }).click();
}

/** Adds a confirmed booking from the past that gave these points. */
export async function givePoints(person: Person, points: number) {
  const supabase = serviceClient();
  const customer = await supabase.from("profiles").select("id").eq("email", person.email).single();
  if (customer.error) throw customer.error;
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  if (service.error) throw service.error;
  const customer_id = customer.data.id;
  const booking = await supabase
    .from("bookings")
    .insert({
      customer_id,
      service_id: service.data.id,
      booking_date: "2026-01-06",
      status: "confirmed",
      price_cents: 1500000,
      points,
      receipt_path: `${customer_id}/${randomUUID()}.pdf`,
    })
    .select("id")
    .single();
  if (booking.error) throw booking.error;
  const { error } = await supabase
    .from("point_movements")
    .insert({ customer_id, kind: "booking_earned", points, booking_id: booking.data.id });
  if (error) throw error;
}

/** Redeems points from "Mis puntos". */
export async function redeemPoints(page: Page, percent: number) {
  await page.getByRole("button", { name: `Canjear ${percent}% de descuento` }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
}

export async function submitLogin(page: Page, person: Person) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
}

export async function loginAsCustomer(page: Page, person: Person) {
  await submitLogin(page, person);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
}

/** The second step to sign in as an admin. */
export async function submitAppCode(page: Page, { appKey }: Person) {
  await expect(page.getByRole("heading", { name: "Verificación en dos pasos" })).toBeVisible();
  await page.getByLabel("Código de 6 números").fill(appCode(appKey!));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

export async function loginAsAdmin(page: Page, person: Person) {
  await submitLogin(page, person);
  await submitAppCode(page, person);
  await expect(page.getByRole("heading", { name: "Turnos", exact: true })).toBeVisible();
}
