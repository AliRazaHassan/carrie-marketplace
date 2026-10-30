"use client";

import { useRouter } from "next/navigation";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { useApi } from "./use-api";
import { buttonClass } from "@/components/ui";
import clsx from "clsx";

/** Opens buyer↔vendor shop chat (compose only creates on first send — Fiore Dash). */
export function MessageVendorButton({
  vendorId,
  productId,
  label = "Message shop",
  className,
}: {
  vendorId: string;
  productId?: string;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { call } = useApi();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openChat() {
    setError(null);
    setPending(true);
    try {
      const res = await call<{ conversationId: string | null }>("GET", `/api/shop-chat/find?vendorId=${encodeURIComponent(vendorId)}`);
      if (!res.ok) {
        if (res.error.code === "UNAUTHENTICATED") {
          router.push(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        setError(res.error.message);
        return;
      }
      if (res.data.conversationId) {
        router.push(`/messages/${res.data.conversationId}`);
        return;
      }
      const q = new URLSearchParams({ vendorId });
      if (productId) q.set("productId", productId);
      router.push(`/messages/new?${q.toString()}`);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" disabled={pending} onClick={() => void openChat()} className={clsx(buttonClass("secondary"), "inline-flex items-center gap-2", className)}>
        <MessageCircle className="h-4 w-4" aria-hidden />
        {pending ? "Opening…" : label}
      </button>
      {error && <p className="mt-2 text-sm text-danger-600">{error}</p>}
    </div>
  );
}
