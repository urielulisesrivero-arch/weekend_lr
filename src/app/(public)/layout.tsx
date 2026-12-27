import type { ReactNode } from "react";
import { WhatsappButton } from "@/features/settings/components/whatsapp-button";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <WhatsappButton />
    </>
  );
}
