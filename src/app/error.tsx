"use client";

import { useEffect } from "react";
import { buttonClass } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="container-page max-w-lg py-20 text-center">
      <h1 className="text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-muted">We couldn&apos;t load this page. Please try again.{error.digest ? ` (Reference: ${error.digest})` : ""}</p>
      <button type="button" className={buttonClass("primary", "md", "mt-6")} onClick={reset}>Try again</button>
    </div>
  );
}
