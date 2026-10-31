"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Smile } from "lucide-react";

const GROUPS: { label: string; emojis: string[] }[] = [
  { label: "Smileys", emojis: ["😀", "😁", "😂", "😊", "😍", "😎", "🙂", "😉", "😢", "😮", "🙌", "👍", "👎", "🙏", "💪", "🔥"] },
  { label: "Objects", emojis: ["❤️", "✨", "⭐", "🎉", "📦", "🛍️", "💳", "📧", "✅", "❌", "⚠️", "💬", "📎", "🖼️", "📄", "🔐"] },
  { label: "Wellness", emojis: ["🧘", "🏃", "🚴", "🥗", "💧", "😴", "🌿", "💊", "🏋️", "🧠", "💚", "🌞", "🌙", "🍵", "🧴", "🫀"] },
];

export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return GROUPS;
    return GROUPS.map((g) => ({ ...g, emojis: g.emojis.filter((e) => e.includes(needle) || g.label.toLowerCase().includes(needle)) })).filter((g) => g.emojis.length);
  }, [q]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line text-ink-soft hover:bg-sand disabled:opacity-50"
        aria-label="Insert emoji"
        aria-expanded={open}
        aria-controls={panelId}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <Smile className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label="Emoji picker" className="absolute bottom-full left-0 z-20 mb-2 w-64 rounded-2xl border border-line bg-white p-3 shadow-lg">
          <label className="sr-only" htmlFor={`${panelId}-search`}>
            Search emoji
          </label>
          <input id={`${panelId}-search`} className="input mb-2 h-9 text-sm" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-48 space-y-2 overflow-y-auto">
            {filtered.map((g) => (
              <div key={g.label}>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">{g.label}</div>
                <div className="grid grid-cols-8 gap-1">
                  {g.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="rounded-md p-1 text-lg hover:bg-sand"
                      onClick={() => {
                        onPick(emoji);
                        setOpen(false);
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {filtered.length === 0 && <p className="text-xs text-muted">No matches</p>}
          </div>
        </div>
      )}
    </div>
  );
}
