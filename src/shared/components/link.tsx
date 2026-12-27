import NextLink from "next/link";
import type { ComponentProps } from "react";
import { LoadingNotice } from "./loading-notice";

/** A link to another page of the site. It tells the person when that page takes a while. */
export function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <LoadingNotice />
    </NextLink>
  );
}
