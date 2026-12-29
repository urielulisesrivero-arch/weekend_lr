import type { ReactNode } from "react";
import { CaptchaProvider } from "@/features/auth/components/captcha";
import { captchaSiteKey } from "@/features/auth/server/captcha";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="narrow auth">
      <CaptchaProvider siteKey={captchaSiteKey()}>{children}</CaptchaProvider>
    </div>
  );
}
