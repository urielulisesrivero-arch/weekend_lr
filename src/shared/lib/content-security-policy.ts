type Options = {
  /** A different random text for each page. Only the scripts of Next.js that have it can run. */
  nonce: string;
  supabaseUrl: string;
  development?: boolean;
  /** Whether the forms of the accounts check that a person sends them. */
  captcha?: boolean;
};

const CLOUDFLARE = " https://challenges.cloudflare.com";

/** Tells the browser what a page can load. Anything else is blocked, also code added by a bug. */
export function contentSecurityPolicy({
  nonce,
  supabaseUrl,
  development = false,
  captcha = false,
}: Options) {
  const supabase = new URL(supabaseUrl).origin;
  return Object.entries({
    "default-src": "'self'",
    // In development, React needs eval to explain the errors.
    "script-src": `'self' 'nonce-${nonce}'${development ? " 'unsafe-eval'" : ""}${captcha ? CLOUDFLARE : ""}`,
    // The components and the viewer of the haircuts have styles of their own.
    "style-src": "'self' 'unsafe-inline'",
    // blob: is a photo or a receipt that the person has just chosen.
    "img-src": `'self' blob: data: ${supabase}`,
    // The browser uploads the receipts and the photos.
    "connect-src": `'self' ${supabase}`,
    // The map, and the check of Cloudflare.
    "frame-src": `https://www.google.com${captcha ? CLOUDFLARE : ""}`,
    "object-src": "'none'",
    "base-uri": "'none'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
  })
    .map(([directive, sources]) => `${directive} ${sources}`)
    .join("; ");
}
