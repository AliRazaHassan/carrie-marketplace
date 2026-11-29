import React, { Fragment, type ReactNode } from "react";
import Link from "next/link";

/** Small safe chat formatter. Raw HTML is always React text; only local product links become anchors. */
export function ChatText({ text }: { text: string }) {
  const cleaned = text.replace(/^#{1,6}\s+/gm, "");
  const tokens = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((\/products\/[a-z0-9-]+)\)/g;
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of cleaned.matchAll(tokens)) {
    parts.push(cleaned.slice(start, match.index));
    parts.push(match[1] ? <strong key={match.index}>{match[1]}</strong> : <Link key={match.index} href={match[3]} className="underline underline-offset-2">{match[2]}</Link>);
    start = match.index! + match[0].length;
  }
  parts.push(cleaned.slice(start));
  return <p className="whitespace-pre-wrap break-words">{parts.map((part, i) => <Fragment key={i}>{part}</Fragment>)}</p>;
}
