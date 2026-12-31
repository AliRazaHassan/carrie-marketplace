"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function PaymentConfirmationRefresh() {
  const router = useRouter();
  useEffect(() => {
    let attempts = 0;
    const timer = setInterval(() => { router.refresh(); if (++attempts >= 30) clearInterval(timer); }, 2000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
