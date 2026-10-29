"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";

/** Uploads one image to /api/uploads and returns its URL. Server re-validates type and size. */
export function ImageUpload({ onUploaded, label = "Upload image" }: { onUploaded: (url: string) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { call, pending } = useApi();
  const { push } = useToast();
  const [name, setName] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return push("error", "Images must be 5 MB or smaller");
    setName(file.name);
    const fd = new FormData();
    fd.append("file", file);
    const res = await call<{ url: string }>("POST", "/api/uploads", fd);
    if (input.current) input.current.value = "";
    setName(null);
    if (!res.ok) return push("error", res.error.message);
    onUploaded(res.data.url);
  }

  return (
    <>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} tabIndex={-1} aria-hidden />
      <button type="button" className={buttonClass("secondary", "sm")} disabled={pending} onClick={() => input.current?.click()}>
        <Upload className="h-4 w-4" aria-hidden /> {pending ? `Uploading ${name ?? ""}…` : label}
      </button>
    </>
  );
}
