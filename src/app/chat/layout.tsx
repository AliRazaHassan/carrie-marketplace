import type { ReactNode } from "react";

/** /chat only redirects into the storefront widget — no dedicated barren page. */
export default function ChatLayout({ children }: { children: ReactNode }) {
  return children;
}
