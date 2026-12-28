import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  createAccount,
  loginAsAdmin,
  loginAsCustomer,
  serviceClient,
  type Person,
} from "./accounts";

const MAP = "https://www.google.com/**";

/** What the policy of each page blocks from now on, for example `script-src-elem inline`. */
async function watchPolicy(page: Page) {
  const blocked: string[] = [];
  await page.exposeFunction("reportBlocked", (text: string) => blocked.push(text));
  await page.addInitScript(() => {
    addEventListener("securitypolicyviolation", (event) => {
      const report = (window as unknown as { reportBlocked: (text: string) => void }).reportBlocked;
      report(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  await page.route(MAP, (route) => route.fulfill({ contentType: "text/html", body: "Mapa" }));
  return blocked;
}

/** Opens a page, and goes through it so that it loads everything. */
async function openAll(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState("networkidle");
}

test("no page needs anything that its policy blocks", async ({ page, browser }) => {
  // It goes through many pages.
  test.slow();
  const blocked = await watchPolicy(page);
  for (const path of ["/", "/login", "/register", "/recover", "/privacy", "/unsubscribe", "/x"]) {
    await openAll(page, path);
  }
  await page.goto("/");
  await expect(page.frameLocator('iframe[title="Mapa del local"]').getByText("Mapa")).toBeVisible();
  await page.getByText("Taper", { exact: true }).click();
  await expect(page.getByRole("img", { name: /^Taper/ })).toBeVisible();

  await loginAsCustomer(page, await createAccount());
  for (const path of ["/bookings", "/points", "/profile", "/bookings/new"]) {
    await openAll(page, path);
  }
  const image = { name: "captura.png", mimeType: "image/png", buffer: await page.screenshot() };
  await page.getByLabel("Comprobante").setInputFiles(image);
  await expect(page.getByText("Comprobante subido: captura.png")).toBeVisible();
  const preview = page.getByRole("img", { name: "Vista previa del comprobante" });
  const width = (picture: typeof preview) =>
    picture.evaluate((element: HTMLImageElement) => element.naturalWidth);
  await expect.poll(() => width(preview)).toBeGreaterThan(0);
  expect(blocked).toEqual([]);

  // A message with a photo, which comes from Supabase.
  const id = crypto.randomUUID();
  const supabase = serviceClient();
  const photo = await page.screenshot({ type: "jpeg" });
  const saved = await supabase.storage
    .from("news")
    .upload(`${id}.jpg`, photo, { contentType: "image/jpeg" });
  expect(saved.error).toBeNull();
  const message = { id, subject: `Foto ${id}`, body: "Hola", photo_alt: `Foto ${id}` };
  expect((await supabase.from("news_messages").insert(message)).error).toBeNull();

  const context = await browser.newContext();
  const admin = await context.newPage();
  const blockedForAdmin = await watchPolicy(admin);
  await loginAsAdmin(admin, await createAccount("admin"));
  for (const section of [
    "bookings",
    "users",
    "services",
    "points",
    "missions",
    "codes",
    "schedule",
    "settings",
    "statistics",
    "news",
  ]) {
    await openAll(admin, `/admin/${section}`);
  }
  const item = admin.getByRole("listitem").filter({ hasText: message.subject });
  await item.getByText("Ver el mensaje").click();
  const sent = item.getByRole("img", { name: `Foto ${id}` });
  await expect.poll(() => width(sent)).toBeGreaterThan(0);
  await admin.getByLabel("Elegir una foto").setInputFiles(image);
  await expect(admin.getByLabel("Cambiar la foto")).toBeAttached();
  expect(blockedForAdmin).toEqual([]);
  await context.close();
  await supabase.from("news_messages").delete().eq("id", id);
});

test("code that a bug adds to a page does not run", async ({ page, request }) => {
  const blocked = await watchPolicy(page);
  await page.goto("/");
  const ran = await page.evaluate(async () => {
    const target = window as unknown as { ran?: boolean };
    const script = document.createElement("script");
    script.textContent = "window.ran = true";
    document.body.append(script);
    document.body.insertAdjacentHTML("beforeend", '<img src="/x" onerror="window.ran = true">');
    const other = document.createElement("script");
    other.src = "https://example.com/x.js";
    document.body.append(other);
    const sent = await fetch("https://example.com/", { mode: "no-cors" }).then(
      () => true,
      () => false,
    );
    return target.ran === true || sent;
  });
  expect(ran).toBe(false);
  await expect.poll(() => blocked).toContain("script-src-elem inline");
  await expect.poll(() => blocked).toContain("script-src-attr inline");
  expect(blocked).toContain("script-src-elem https://example.com/x.js");
  expect(blocked).toContain("connect-src https://example.com/");

  // Each answer has another nonce, so nobody can know the next one.
  const nonce = async () =>
    /'nonce-([^']+)'/.exec((await request.get("/")).headers()["content-security-policy"]!)![1];
  expect(await nonce()).not.toBe(await nonce());
});

test("every answer has the security headers, and no site can show this one inside", async ({
  page,
  request,
  baseURL,
}) => {
  for (const path of ["/", "/login", "/offline.html", "/sw.js", "/api/cron/receipts"]) {
    const headers = (await request.get(path)).headers();
    expect(headers, path).toMatchObject({
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "strict-transport-security": expect.stringContaining("max-age="),
      "permissions-policy": expect.stringContaining("camera=()"),
      "x-frame-options": "DENY",
    });
    expect(headers["x-powered-by"], path).toBeUndefined();
  }

  await page.route("https://other.example/", (route) =>
    route.fulfill({ contentType: "text/html", body: `<iframe src="${baseURL}/login"></iframe>` }),
  );
  await page.goto("https://other.example/");
  // The browser shows an error of its own in place of the page.
  await expect.poll(() => page.frames()[1]?.url()).toMatch(/^chrome-error:/);
});

const INJECTIONS = [
  "' or '1'='1",
  "'; drop table profiles; --",
  "%",
  "x,id.neq.0)",
  "\\' or 1=1 --",
];

test("the address of a page with SQL finds nothing and breaks nothing", async ({ page }) => {
  const customer = await createAccount();
  await loginAsAdmin(page, await createAccount("admin"));
  for (const text of INJECTIONS) {
    const value = encodeURIComponent(text);
    await page.goto(`/admin/users?search=${value}`);
    await expect(page.getByRole("heading", { level: 1 }), text).toHaveText("Usuarios registrados");
    await expect(page.getByLabel("Buscar")).toHaveValue(text);
    await expect(page.getByText(customer.email), text).toHaveCount(0);
    for (const path of [
      `/admin/users?page=${value}`,
      `/admin/users/${value}`,
      `/admin/bookings?view=${value}&page=${value}`,
      `/admin/bookings/${value}/receipt`,
      `/admin/codes?code=${value}`,
      `/admin/statistics?from=${value}&to=${value}`,
      `/unsubscribe?token=${value}`,
      `/login?next=${value}`,
    ]) {
      expect((await page.request.get(path)).status(), path).toBeLessThan(500);
    }
  }
});

test("the API gives a customer nothing of another one, whatever they send", async () => {
  const [victim, person] = [await createAccount(), await createAccount()];
  const api = await signIn(person);
  for (const text of INJECTIONS) {
    const answers = [
      await api.from("profiles").select("*").eq("email", text),
      await api.from("profiles").select("*").or(`email.eq.${text},id.not.is.null`),
      await api.rpc("search_users", { p_words: [text] }),
      await api.from("bookings").select("*").eq("id", text),
      await api.from("redemptions").select("*").eq("code", text),
      await api.storage.from("receipts").list(text),
    ];
    for (const { data } of answers) expect(JSON.stringify(data)).not.toContain(victim.email);
    const refused = await api.rpc("use_redemption", { p_code: text });
    expect(refused.error?.message).toBe("not_allowed");
  }
  const { data } = await api.from("profiles").select("email");
  expect(data).toEqual([{ email: person.email }]);
  const promoted = await api.from("profiles").update({ role: "admin" }).eq("email", person.email);
  expect(promoted.error?.message).toContain("permission denied");
});

/** Like someone who takes the address and the public key from the browser. */
async function signIn({ email, password }: Person) {
  const api = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await api.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return api;
}
