import type { ReactNode } from "react";

/**
 * Kill the storefront body paper + slate/blue radial wash on /chat.
 * Carrie concierge must sit on pure white only.
 */
export default function ChatLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            html, body {
              background: #ffffff !important;
              background-image: none !important;
            }
            main#main {
              background: #ffffff !important;
            }
          `,
        }}
      />
      {children}
    </>
  );
}
