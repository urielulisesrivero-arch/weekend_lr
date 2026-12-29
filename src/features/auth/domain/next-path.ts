/** Any origin works. It only shows whether an address leaves the site. */
const SITE = "http://site.invalid";

/** The page to open after signing in, or undefined if it is not a page of this site. */
export function readNextPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/")) return undefined;
  // The same reading of the address that the browser does, which ignores tabs and turns \ into /.
  const url = URL.parse(value, SITE);
  if (url?.origin !== SITE) return undefined;
  const path = url.pathname + url.search;
  // Cleaning "/.//example.com" leaves "//example.com", which is another site.
  return path.startsWith("//") ? undefined : path;
}

type SignInPath = "/login" | "/register" | "/recover" | "/second-step" | "/second-step/expired";

/** Adds the page to open after signing in to the address of a sign-in page. */
export function withNext(path: SignInPath, next: string | undefined) {
  return next ? `${path}?${new URLSearchParams({ next })}` : path;
}

export function homePath(role: "customer" | "admin") {
  return role === "admin" ? "/admin/bookings" : "/profile";
}
