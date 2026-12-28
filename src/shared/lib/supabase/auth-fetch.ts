import { supabaseEnv } from "./env";

/**
 * The server asks Supabase for the visitors, so Supabase would count all of them as one address, and
 * the abuse of one would block the rest. This says the real address of each visitor. Supabase only
 * believes it with the secret key, so that key goes in the requests about accounts and in no other.
 *
 * `CLIENT_IP_HEADER` is the header where the host of the site writes the address. It has to be one
 * that visitors cannot send. Without it, or without the secret key, nothing changes.
 */
export function authFetch(visitor: Pick<Headers, "get">): typeof fetch | undefined {
  const header = process.env.CLIENT_IP_HEADER;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!header || !secret) return undefined;
  const { url, key } = supabaseEnv();
  const accounts = new URL("/auth/v1/", url).href;
  const address = visitor.get(header)?.trim();
  return (input, init) => {
    const target = input instanceof Request ? input.url : String(input);
    if (!target.startsWith(accounts)) return fetch(input, init);
    const headers = new Headers(init?.headers);
    headers.set("apikey", secret);
    // The session of a person stays as it is.
    if (headers.get("authorization") === `Bearer ${key}`) {
      headers.set("authorization", `Bearer ${secret}`);
    }
    if (address) headers.set("sb-forwarded-for", address);
    return fetch(input, { ...init, headers });
  };
}
