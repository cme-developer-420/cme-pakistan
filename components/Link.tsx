import NextLink from "next/link";
import type { ComponentProps } from "react";

/** The link of every signed-in screen. Next would ask the server about each link in view, without getting the page itself; NavPulse fetches the pages that are likely to be opened. */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
