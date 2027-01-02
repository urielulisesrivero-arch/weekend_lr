import type { ReactNode } from "react";
import { WhatsappButton } from "@/features/settings/components/whatsapp-button";
import { AccountMenu } from "@/shared/components/account-menu";

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AccountMenu signedIn />
      {children}
      <WhatsappButton />
    </>
  );
}
