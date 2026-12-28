import { config } from "zod/v4/core";

// Next.js runs this file in the browser before the page. Zod would try to use eval to go faster,
// and the policy in proxy.ts blocks it. It works the same without it.
config({ jitless: true });
