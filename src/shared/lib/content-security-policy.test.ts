import { expect, it } from "vitest";
import { contentSecurityPolicy } from "./content-security-policy";

const options = { nonce: "abc", supabaseUrl: "https://project.supabase.co/" };

it("allows only what the page uses", () => {
  const policy = contentSecurityPolicy(options).split("; ");
  expect(policy).toContain("script-src 'self' 'nonce-abc'");
  expect(policy).toContain("connect-src 'self' https://project.supabase.co");
  expect(policy).toContain("frame-src https://www.google.com");
  expect(policy).toContain("frame-ancestors 'none'");
});

it("allows eval only in development", () => {
  expect(contentSecurityPolicy(options)).not.toContain("unsafe-eval");
  expect(contentSecurityPolicy({ ...options, development: true })).toContain("'unsafe-eval'");
});

it("allows Cloudflare only when it checks the forms", () => {
  expect(contentSecurityPolicy(options)).not.toContain("cloudflare");
  const policy = contentSecurityPolicy({ ...options, captcha: true }).split("; ");
  const cloudflare = "https://challenges.cloudflare.com";
  expect(policy).toContain(`script-src 'self' 'nonce-abc' ${cloudflare}`);
  expect(policy).toContain(`frame-src https://www.google.com ${cloudflare}`);
});
